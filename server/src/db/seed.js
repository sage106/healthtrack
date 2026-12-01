import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDb, disconnectDb } from './connectDb.js';
import { Patient } from '../models/Patient.js';
import { SymptomLog } from '../models/SymptomLog.js';

const SAMPLE_PATIENT_ID = 'PAT-1001';
const SAMPLE_PATIENT_NAME = 'Maya Lin';

/**
 * Builds 12 realistic symptom entries spanning the last 30 days for demo purposes.
 *
 * @param {Date} [referenceDate=new Date()]
 */
export function buildSampleLogs(referenceDate = new Date()) {
  const daysAgo = (days, hourUtc = 9, minuteUtc = 0) => {
    const d = new Date(
      Date.UTC(
        referenceDate.getUTCFullYear(),
        referenceDate.getUTCMonth(),
        referenceDate.getUTCDate() - days,
        hourUtc,
        minuteUtc,
        0,
        0
      )
    );
    return d;
  };

  return [
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Mild morning headache and neck stiffness',
      severity: 4,
      timestamp: daysAgo(27, 8, 30),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Fatigue after light afternoon walk',
      severity: 5,
      timestamp: daysAgo(24, 15, 10),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Throbbing frontal headache with sensitivity to light',
      severity: 8,
      timestamp: daysAgo(20, 10, 0),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Headache eased after hydration and rest',
      severity: 5,
      timestamp: daysAgo(20, 18, 45),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Brief dizziness when standing up quickly',
      severity: 6,
      timestamp: daysAgo(15, 9, 20),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Low-grade tension headache during work',
      severity: 5,
      timestamp: daysAgo(11, 14, 0),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Nausea and persistent migraine behind right eye',
      severity: 7,
      timestamp: daysAgo(8, 11, 15),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Mild residual fatigue, appetite returning',
      severity: 3,
      timestamp: daysAgo(6, 16, 30),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Slight temple pressure in the morning',
      severity: 4,
      timestamp: daysAgo(4, 8, 45),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Feeling steady; mild shoulder tightness only',
      severity: 2,
      timestamp: daysAgo(2, 12, 0),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Brief afternoon headache after screen time',
      severity: 4,
      timestamp: daysAgo(1, 16, 20),
    },
    {
      patientId: SAMPLE_PATIENT_ID,
      description: 'Slight morning fatigue, no headache',
      severity: 2,
      timestamp: daysAgo(0, 8, 15),
    },
  ];
}

async function runSeed() {
  try {
    await connectDb(process.env.MONGODB_URI);
    await Patient.updateOne(
      { patientId: SAMPLE_PATIENT_ID },
      { $setOnInsert: { patientId: SAMPLE_PATIENT_ID, name: SAMPLE_PATIENT_NAME } },
      { upsert: true }
    );
    const sampleLogs = buildSampleLogs();

    let inserted = 0;
    for (const entry of sampleLogs) {
      const result = await SymptomLog.updateOne(
        { patientId: entry.patientId, timestamp: entry.timestamp },
        { $setOnInsert: entry },
        { upsert: true }
      );
      if (result.upsertedCount > 0) {
        inserted += 1;
      }
    }

    console.log(
      `Seed complete for ${SAMPLE_PATIENT_ID}: ${inserted} new logs inserted (${sampleLogs.length} total sample entries checked).`
    );
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase() ===
    import.meta.url.toLowerCase();

if (isDirectExecution) {
  runSeed();
}
