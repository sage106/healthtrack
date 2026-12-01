import { ConflictError, ValidationError } from '../errors/AppError.js';
import { Patient } from '../models/Patient.js';
import { SymptomLog } from '../models/SymptomLog.js';
import { ensurePatientForSymptom } from './patientService.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Maps a Mongoose document or lean object into a stable API DTO.
 *
 * @param {Record<string, any>} doc
 * @returns {{ id: string, patientId: string, description: string, severity: number, timestamp: string, createdAt?: string }}
 */
export function toSymptomDto(doc) {
  return {
    id: String(doc._id ?? doc.id),
    patientId: doc.patientId,
    description: doc.description,
    severity: doc.severity,
    timestamp: new Date(doc.timestamp).toISOString(),
    ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
  };
}

/**
 * Rounds a number to 2 decimal places.
 *
 * @param {number} value
 * @returns {number}
 */
function roundTwo(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Resolves a unique timestamp for a patient when no explicit timestamp is provided.
 * Ensures rapid consecutive submissions never collide on the same millisecond.
 *
 * @param {string} patientId
 * @param {typeof SymptomLog} model
 * @returns {Promise<Date>}
 */
async function resolveUniqueTimestamp(patientId, model) {
  const latest = await model
    .findOne({ patientId })
    .sort({ timestamp: -1 })
    .select('timestamp')
    .lean();

  const nowMs = Date.now();
  const latestMs = latest?.timestamp ? new Date(latest.timestamp).getTime() : 0;
  return new Date(Math.max(nowMs, latestMs + 1));
}

/**
 * Persists a validated symptom log to MongoDB after ensuring the patientId has a name.
 *
 * @param {{ patientId: string, patientName?: string|null, description: string, severity: number, timestamp: Date|null }} input
 * @param {typeof SymptomLog} [model=SymptomLog]
 * @param {typeof Patient} [patientModel=Patient]
 * @returns {Promise<ReturnType<typeof toSymptomDto> & { patientName: string }>}
 */
export async function createSymptomLog(
  input,
  model = SymptomLog,
  patientModel = Patient
) {
  const patient = await ensurePatientForSymptom(
    {
      patientId: input.patientId,
      patientName: input.patientName ?? null,
    },
    patientModel
  );

  const timestamp =
    input.timestamp ?? (await resolveUniqueTimestamp(input.patientId, model));

  try {
    const created = await model.create({
      patientId: input.patientId,
      description: input.description,
      severity: input.severity,
      timestamp,
    });

    return {
      ...toSymptomDto(created),
      patientName: patient.name,
    };
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError(
        `A symptom log already exists for patient "${input.patientId}" at ${timestamp.toISOString()}.`
      );
    }
    if (err?.name === 'ValidationError') {
      throw new ValidationError(err.message);
    }
    throw err;
  }
}

/**
 * Retrieves all symptom logs for a patient sorted in ascending order by timestamp.
 *
 * @param {string} patientId
 * @param {typeof SymptomLog} [model=SymptomLog]
 * @returns {Promise<Array<ReturnType<typeof toSymptomDto>>>}
 */
export async function getSymptomsByPatient(patientId, model = SymptomLog) {
  const docs = await model
    .find({ patientId })
    .sort({ timestamp: 1, _id: 1 })
    .lean();

  return docs.map(toSymptomDto);
}

/**
 * Computes daily average symptom severity over the trailing `days` window
 * and overall clinical summary statistics for a patient.
 *
 * @param {string} patientId
 * @param {number} [days=30]
 * @param {typeof SymptomLog} [model=SymptomLog]
 * @param {Date} [referenceDate=new Date()]
 */
export async function getSeverityTrendsByPatient(
  patientId,
  days = 30,
  model = SymptomLog,
  referenceDate = new Date()
) {
  const endDate = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
      23,
      59,
      59,
      999
    )
  );
  const startDate = new Date(endDate.getTime() - (days - 1) * MS_PER_DAY);
  startDate.setUTCHours(0, 0, 0, 0);

  const recent7Start = new Date(endDate.getTime() - 6 * MS_PER_DAY);
  recent7Start.setUTCHours(0, 0, 0, 0);

  const [dailyRows, summaryRows, recent7Rows, latestDoc] = await Promise.all([
    model.aggregate([
      {
        $match: {
          patientId,
          timestamp: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$timestamp',
              timezone: 'UTC',
            },
          },
          averageSeverity: { $avg: '$severity' },
          minSeverity: { $min: '$severity' },
          maxSeverity: { $max: '$severity' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    model.aggregate([
      { $match: { patientId } },
      {
        $group: {
          _id: null,
          totalLogs: { $sum: 1 },
          overallAverageSeverity: { $avg: '$severity' },
          peakSeverity: { $max: '$severity' },
        },
      },
    ]),
    model.aggregate([
      {
        $match: {
          patientId,
          timestamp: { $gte: recent7Start, $lte: endDate },
        },
      },
      {
        $group: {
          _id: null,
          recent7DayAverage: { $avg: '$severity' },
        },
      },
    ]),
    model
      .findOne({ patientId })
      .sort({ timestamp: -1, _id: -1 })
      .select('severity timestamp')
      .lean(),
  ]);

  const points = dailyRows.map((row) => ({
    date: row._id,
    averageSeverity: roundTwo(row.averageSeverity),
    minSeverity: row.minSeverity,
    maxSeverity: row.maxSeverity,
    count: row.count,
  }));

  const summary = summaryRows[0];
  const windowLogsCount = points.reduce((sum, point) => sum + point.count, 0);
  const windowWeightedSum = points.reduce(
    (sum, point) => sum + point.averageSeverity * point.count,
    0
  );

  return {
    patientId,
    days,
    range: {
      start: startDate.toISOString(),
      end: endDate.toISOString(),
    },
    points,
    summary: {
      totalLogs: summary?.totalLogs ?? 0,
      windowLogsCount,
      overallAverageSeverity: summary
        ? roundTwo(summary.overallAverageSeverity)
        : null,
      windowAverageSeverity:
        windowLogsCount > 0 ? roundTwo(windowWeightedSum / windowLogsCount) : null,
      recent7DayAverage: recent7Rows[0]
        ? roundTwo(recent7Rows[0].recent7DayAverage)
        : null,
      peakSeverity: summary?.peakSeverity ?? null,
      latestSeverity: latestDoc?.severity ?? null,
      latestTimestamp: latestDoc?.timestamp
        ? new Date(latestDoc.timestamp).toISOString()
        : null,
    },
  };
}
