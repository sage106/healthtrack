import type { TrendPoint } from '../types/symptom';

const PATIENT_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface FormValidationErrors {
  patientId?: string;
  patientName?: string;
  description?: string;
  severity?: string;
  timestamp?: string;
}

export interface SeverityMeta {
  label: 'Mild' | 'Moderate' | 'Severe';
  tone: 'mild' | 'moderate' | 'severe';
}

export interface ChartDaySlot {
  date: string;
  shortLabel: string;
  averageSeverity: number | null;
  minSeverity: number | null;
  maxSeverity: number | null;
  count: number;
}

/**
 * Checks whether a patientId string matches the allowed format.
 */
export function isValidPatientIdFormat(patientId: string): boolean {
  const trimmed = patientId.trim();
  return trimmed.length > 0 && trimmed.length <= 64 && PATIENT_ID_PATTERN.test(trimmed);
}

/**
 * Validates symptom submission fields on the client prior to API dispatch.
 */
export function validateSymptomForm(input: {
  patientId: string;
  patientName?: string;
  requirePatientName?: boolean;
  description: string;
  severity: number | string;
  timestamp?: string;
}): FormValidationErrors {
  const errors: FormValidationErrors = {};
  const trimmedPatient = input.patientId.trim();
  const trimmedName = (input.patientName ?? '').trim();
  const trimmedDescription = input.description.trim();

  if (!trimmedPatient) {
    errors.patientId = 'Patient ID is required.';
  } else if (trimmedPatient.length > 64) {
    errors.patientId = 'Patient ID must be 64 characters or fewer.';
  } else if (!PATIENT_ID_PATTERN.test(trimmedPatient)) {
    errors.patientId =
      'Patient ID may only contain letters, numbers, hyphens, and underscores.';
  }

  if (input.requirePatientName) {
    if (!trimmedName) {
      errors.patientName = 'Patient name is required for a new Patient ID.';
    } else if (trimmedName.length > 100) {
      errors.patientName = 'Patient name must be 100 characters or fewer.';
    }
  } else if (trimmedName.length > 100) {
    errors.patientName = 'Patient name must be 100 characters or fewer.';
  }

  if (!trimmedDescription) {
    errors.description = 'Please enter a symptom description.';
  } else if (trimmedDescription.length > 500) {
    errors.description = 'Symptom description must be 500 characters or fewer.';
  }

  const parsedSeverity =
    typeof input.severity === 'number'
      ? input.severity
      : /^-?\d+$/.test(String(input.severity).trim())
        ? Number(String(input.severity).trim())
        : NaN;

  if (!Number.isInteger(parsedSeverity) || parsedSeverity < 1 || parsedSeverity > 10) {
    errors.severity = 'Severity must be a whole number from 1 to 10.';
  }

  if (input.timestamp && input.timestamp.trim()) {
    const parsedDate = new Date(input.timestamp.trim());
    if (Number.isNaN(parsedDate.getTime())) {
      errors.timestamp = 'Please provide a valid date and time.';
    }
  }

  return errors;
}

/**
 * Formats a patient display label pairing name and ID so duplicate names stay unambiguous.
 */
export function formatPatientDisplay(
  patientId: string,
  patientName: string | null | undefined
): string {
  const id = patientId.trim();
  const name = patientName?.trim();
  if (!id) {
    return '—';
  }
  return name ? `${name} (${id})` : id;
}

/**
 * Classifies numeric severity (1-10) into clinical bands.
 */
export function getSeverityMeta(severity: number): SeverityMeta {
  if (severity <= 3) {
    return { label: 'Mild', tone: 'mild' };
  }
  if (severity <= 6) {
    return { label: 'Moderate', tone: 'moderate' };
  }
  return { label: 'Severe', tone: 'severe' };
}

/**
 * Formats an ISO timestamp into a readable local date/time string.
 */
export function formatDisplayTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

/**
 * Formats a YYYY-MM-DD UTC date string into a compact MM/DD axis label.
 */
export function formatShortUtcDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) {
    return dateKey;
  }
  return `${parts[1]}/${parts[2]}`;
}

/**
 * Aligns aggregated daily trend points onto a continuous `days`-day UTC calendar timeline.
 */
export function buildThirtyDaySeries(
  points: TrendPoint[],
  referenceDate: Date = new Date(),
  days = 30
): ChartDaySlot[] {
  const byDate = new Map<string, TrendPoint>();
  for (const point of points) {
    byDate.set(point.date, point);
  }

  const endUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );

  const slots: ChartDaySlot[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(endUtc - offset * MS_PER_DAY);
    const key = dayDate.toISOString().slice(0, 10);
    const match = byDate.get(key);

    slots.push({
      date: key,
      shortLabel: formatShortUtcDate(key),
      averageSeverity: match ? match.averageSeverity : null,
      minSeverity: match ? match.minSeverity : null,
      maxSeverity: match ? match.maxSeverity : null,
      count: match ? match.count : 0,
    });
  }

  return slots;
}
