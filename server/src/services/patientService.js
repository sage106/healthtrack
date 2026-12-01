import { NotFoundError, ValidationError } from '../errors/AppError.js';
import { Patient } from '../models/Patient.js';

/**
 * Maps a Mongoose Patient document or lean object into an API DTO.
 *
 * @param {Record<string, any>} doc
 */
export function toPatientDto(doc) {
  return {
    patientId: doc.patientId,
    name: doc.name,
    ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
    ...(doc.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
  };
}

/**
 * Fetches a patient profile by exact patientId, or null if not registered yet.
 *
 * @param {string} patientId
 * @param {typeof Patient} [patientModel=Patient]
 */
export async function getPatientById(patientId, patientModel = Patient) {
  const doc = await patientModel.findOne({ patientId }).lean();
  return doc ? toPatientDto(doc) : null;
}

/**
 * Fetches a patient profile by exact patientId or throws 404 NotFoundError.
 *
 * @param {string} patientId
 * @param {typeof Patient} [patientModel=Patient]
 */
export async function requirePatientById(patientId, patientModel = Patient) {
  const patient = await getPatientById(patientId, patientModel);
  if (!patient) {
    throw new NotFoundError(`No patient profile found for "${patientId}".`);
  }
  return patient;
}

/**
 * Creates or updates a patient profile keyed by unique patientId.
 * Multiple distinct patientIds may share the same patient name.
 *
 * @param {{ patientId: string, name: string }} input
 * @param {typeof Patient} [patientModel=Patient]
 */
export async function upsertPatient(input, patientModel = Patient) {
  const updated = await patientModel
    .findOneAndUpdate(
      { patientId: input.patientId },
      {
        $set: { name: input.name },
        $setOnInsert: { patientId: input.patientId },
      },
      { upsert: true, new: true, runValidators: true }
    )
    .lean();

  return toPatientDto(updated);
}

/**
 * Ensures a patientId has a registered name before recording a symptom log.
 * If the patient already exists, returns their canonical profile without overwriting it.
 *
 * @param {{ patientId: string, patientName: string|null }} input
 * @param {typeof Patient} [patientModel=Patient]
 */
export async function ensurePatientForSymptom(input, patientModel = Patient) {
  const existing = await getPatientById(input.patientId, patientModel);
  if (existing) {
    return existing;
  }

  if (!input.patientName) {
    throw new ValidationError('Patient name is required for a new Patient ID.', {
      patientName: 'Patient name is required for a new Patient ID.',
    });
  }

  try {
    const created = await patientModel.create({
      patientId: input.patientId,
      name: input.patientName,
    });
    return toPatientDto(created);
  } catch (err) {
    if (err?.code === 11000) {
      const concurrent = await getPatientById(input.patientId, patientModel);
      if (concurrent) return concurrent;
    }
    throw err;
  }
}
