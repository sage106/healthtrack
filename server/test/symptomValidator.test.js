import assert from 'node:assert/strict';
import test from 'node:test';
import { ValidationError } from '../src/errors/AppError.js';
import {
  validateCreateSymptomInput,
  validatePatientId,
  validatePatientName,
  validateTrendDays,
  validateUpsertPatientInput,
} from '../src/validation/symptomValidator.js';

test('validatePatientId accepts valid alphanumeric, hyphen, and underscore IDs', () => {
  assert.deepEqual(validatePatientId('  PAT-1001_A  '), {
    value: 'PAT-1001_A',
    error: null,
  });
});

test('validatePatientId rejects empty or malformed IDs', () => {
  assert.ok(validatePatientId('').error);
  assert.ok(validatePatientId('   ').error);
  assert.ok(validatePatientId('PAT 1001').error);
  assert.ok(validatePatientId(null).error);
});

test('validateCreateSymptomInput accepts valid payload and snake_case patient_id alias', () => {
  const result = validateCreateSymptomInput({
    patient_id: 'PAT-2026',
    description: '  Persistent migraine behind left eye  ',
    severity: 8,
    timestamp: '2026-12-01T10:15:00.000Z',
  });

  assert.equal(result.patientId, 'PAT-2026');
  assert.equal(result.description, 'Persistent migraine behind left eye');
  assert.equal(result.severity, 8);
  assert.equal(result.timestamp.toISOString(), '2026-12-01T10:15:00.000Z');
});

test('validateCreateSymptomInput rejects empty or whitespace-only descriptions', () => {
  for (const badDescription of ['', '   ', '\t\n', null, undefined, 123]) {
    assert.throws(
      () =>
        validateCreateSymptomInput({
          patientId: 'PAT-1001',
          description: badDescription,
          severity: 5,
        }),
      (err) => err instanceof ValidationError && Boolean(err.details?.description)
    );
  }
});

test('validateCreateSymptomInput rejects out-of-range or non-integer severity', () => {
  for (const badSeverity of [0, -1, 11, 5.5, '5.5', 'high', '', null, undefined, true]) {
    assert.throws(
      () =>
        validateCreateSymptomInput({
          patientId: 'PAT-1001',
          description: 'Headache',
          severity: badSeverity,
        }),
      (err) => err instanceof ValidationError && Boolean(err.details?.severity)
    );
  }
});

test('validateCreateSymptomInput accepts boundary severities 1 and 10', () => {
  const low = validateCreateSymptomInput({
    patientId: 'PAT-1001',
    description: 'Mild fatigue',
    severity: 1,
  });
  const high = validateCreateSymptomInput({
    patientId: 'PAT-1001',
    description: 'Severe chest tightness',
    severity: 10,
  });

  assert.equal(low.severity, 1);
  assert.equal(high.severity, 10);
});

test('validateCreateSymptomInput rejects invalid optional timestamp', () => {
  assert.throws(
    () =>
      validateCreateSymptomInput({
        patientId: 'PAT-1001',
        description: 'Nausea',
        severity: 4,
        timestamp: 'not-a-valid-date',
      }),
    (err) => err instanceof ValidationError && Boolean(err.details?.timestamp)
  );
});

test('validateTrendDays validates integer bounds 1..365', () => {
  assert.equal(validateTrendDays(undefined, 30), 30);
  assert.equal(validateTrendDays('14', 30), 14);
  assert.throws(() => validateTrendDays('0', 30), ValidationError);
  assert.throws(() => validateTrendDays('366', 30), ValidationError);
  assert.throws(() => validateTrendDays('abc', 30), ValidationError);
});

test('validatePatientName and validateUpsertPatientInput validate non-empty names', () => {
  assert.deepEqual(validatePatientName('  Maya Lin  '), {
    value: 'Maya Lin',
    error: null,
  });
  assert.ok(validatePatientName('   ').error);
  assert.ok(validatePatientName(null).error);

  const upserted = validateUpsertPatientInput('PAT-1001', { name: '  John Smith  ' });
  assert.deepEqual(upserted, { patientId: 'PAT-1001', name: 'John Smith' });

  assert.throws(
    () => validateCreateSymptomInput({
      patientId: 'PAT-1001',
      patientName: '   ',
      description: 'Headache',
      severity: 5,
    }),
    (err) => err instanceof ValidationError && Boolean(err.details?.patientName)
  );
});
