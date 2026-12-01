import { ValidationError } from '../errors/AppError.js';

const PATIENT_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const MAX_PATIENT_ID_LENGTH = 64;
const MAX_PATIENT_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

/**
 * Validates and normalizes a patient ID string.
 *
 * @param {unknown} rawPatientId
 * @returns {{ value: string|null, error: string|null }}
 */
export function validatePatientId(rawPatientId) {
  if (typeof rawPatientId !== 'string') {
    return { value: null, error: 'Patient ID is required.' };
  }

  const trimmed = rawPatientId.trim();
  if (!trimmed) {
    return { value: null, error: 'Patient ID cannot be empty.' };
  }

  if (trimmed.length > MAX_PATIENT_ID_LENGTH) {
    return {
      value: null,
      error: `Patient ID must be ${MAX_PATIENT_ID_LENGTH} characters or fewer.`,
    };
  }

  if (!PATIENT_ID_PATTERN.test(trimmed)) {
    return {
      value: null,
      error: 'Patient ID may only contain letters, numbers, hyphens, and underscores.',
    };
  }

  return { value: trimmed, error: null };
}

/**
 * Validates and normalizes a patient name string.
 *
 * @param {unknown} rawName
 * @returns {{ value: string|null, error: string|null }}
 */
export function validatePatientName(rawName) {
  if (typeof rawName !== 'string') {
    return { value: null, error: 'Patient name is required.' };
  }

  const trimmed = rawName.trim();
  if (!trimmed) {
    return { value: null, error: 'Patient name cannot be empty.' };
  }

  if (trimmed.length > MAX_PATIENT_NAME_LENGTH) {
    return {
      value: null,
      error: `Patient name must be ${MAX_PATIENT_NAME_LENGTH} characters or fewer.`,
    };
  }

  return { value: trimmed, error: null };
}

/**
 * Validates and parses a symptom severity value (integer 1-10).
 *
 * @param {unknown} rawSeverity
 * @returns {{ value: number|null, error: string|null }}
 */
export function validateSeverity(rawSeverity) {
  if (rawSeverity === undefined || rawSeverity === null || rawSeverity === '') {
    return { value: null, error: 'Severity is required and must be an integer between 1 and 10.' };
  }

  let parsed = null;
  if (typeof rawSeverity === 'number') {
    parsed = rawSeverity;
  } else if (typeof rawSeverity === 'string' && /^-?\d+$/.test(rawSeverity.trim())) {
    parsed = Number(rawSeverity.trim());
  }

  if (parsed === null || !Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
    return {
      value: null,
      error: 'Severity must be a whole number between 1 and 10.',
    };
  }

  return { value: parsed, error: null };
}

/**
 * Validates an optional ISO-8601 / date-time value.
 *
 * @param {unknown} rawTimestamp
 * @returns {{ value: Date|null, error: string|null }}
 */
export function validateOptionalTimestamp(rawTimestamp) {
  if (rawTimestamp === undefined || rawTimestamp === null || rawTimestamp === '') {
    return { value: null, error: null };
  }

  if (typeof rawTimestamp !== 'string' && !(rawTimestamp instanceof Date)) {
    return { value: null, error: 'Timestamp must be a valid ISO-8601 date string.' };
  }

  const parsed = rawTimestamp instanceof Date ? rawTimestamp : new Date(rawTimestamp.trim());
  if (Number.isNaN(parsed.getTime())) {
    return { value: null, error: 'Timestamp must be a valid ISO-8601 date string.' };
  }

  return { value: parsed, error: null };
}

/**
 * Validates the request payload for creating a symptom log.
 * Accepts both `patientId`/`patient_id` and `patientName`/`patient_name`.
 *
 * @param {unknown} body
 * @returns {{ patientId: string, patientName: string|null, description: string, severity: number, timestamp: Date|null }}
 * @throws {ValidationError}
 */
export function validateCreateSymptomInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const details = {};
  const rawPatientId = body.patientId ?? body.patient_id;
  const patientResult = validatePatientId(rawPatientId);
  if (patientResult.error) {
    details.patientId = patientResult.error;
  }

  const rawPatientName = body.patientName ?? body.patient_name;
  let patientName = null;
  if (rawPatientName !== undefined && rawPatientName !== null) {
    const nameResult = validatePatientName(rawPatientName);
    if (nameResult.error) {
      details.patientName = nameResult.error;
    } else {
      patientName = nameResult.value;
    }
  }

  let description = null;
  if (typeof body.description !== 'string' || !body.description.trim()) {
    details.description = 'Symptom description cannot be empty.';
  } else if (body.description.trim().length > MAX_DESCRIPTION_LENGTH) {
    details.description = `Symptom description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  } else {
    description = body.description.trim();
  }

  const severityResult = validateSeverity(body.severity);
  if (severityResult.error) {
    details.severity = severityResult.error;
  }

  const timestampResult = validateOptionalTimestamp(body.timestamp);
  if (timestampResult.error) {
    details.timestamp = timestampResult.error;
  }

  const errorKeys = Object.keys(details);
  if (errorKeys.length > 0) {
    throw new ValidationError(details[errorKeys[0]], details);
  }

  return {
    patientId: patientResult.value,
    patientName,
    description,
    severity: severityResult.value,
    timestamp: timestampResult.value,
  };
}

/**
 * Validates the request payload for creating or updating a patient profile.
 *
 * @param {unknown} rawPatientId
 * @param {unknown} body
 * @returns {{ patientId: string, name: string }}
 * @throws {ValidationError}
 */
export function validateUpsertPatientInput(rawPatientId, body) {
  const details = {};
  const idResult = validatePatientId(rawPatientId);
  if (idResult.error) {
    details.patientId = idResult.error;
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const nameResult = validatePatientName(body.name ?? body.patientName ?? body.patient_name);
  if (nameResult.error) {
    details.name = nameResult.error;
  }

  const errorKeys = Object.keys(details);
  if (errorKeys.length > 0) {
    throw new ValidationError(details[errorKeys[0]], details);
  }

  return {
    patientId: idResult.value,
    name: nameResult.value,
  };
}

/**
 * Validates the `days` query parameter for trend aggregation.
 *
 * @param {unknown} rawDays
 * @param {number} [defaultDays=30]
 * @returns {number}
 * @throws {ValidationError}
 */
export function validateTrendDays(rawDays, defaultDays = 30) {
  if (rawDays === undefined || rawDays === null || rawDays === '') {
    return defaultDays;
  }

  if (typeof rawDays !== 'string' || !/^\d+$/.test(rawDays.trim())) {
    throw new ValidationError('Query parameter "days" must be an integer between 1 and 365.', {
      days: 'Days must be an integer between 1 and 365.',
    });
  }

  const days = Number(rawDays.trim());
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new ValidationError('Query parameter "days" must be an integer between 1 and 365.', {
      days: 'Days must be an integer between 1 and 365.',
    });
  }

  return days;
}
