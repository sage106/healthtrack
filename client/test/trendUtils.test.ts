import { describe, expect, it } from 'vitest';
import {
  buildThirtyDaySeries,
  formatPatientDisplay,
  getSeverityMeta,
  validateSymptomForm,
} from '../src/utils/trendUtils';

describe('validateSymptomForm', () => {
  it('passes for valid symptom input', () => {
    const errors = validateSymptomForm({
      patientId: 'PAT-1001',
      description: 'Mild cough in the morning',
      severity: '4',
    });
    expect(errors).toEqual({});
  });

  it('requires patientName when registering a new Patient ID', () => {
    const missing = validateSymptomForm({
      patientId: 'PAT-2045',
      patientName: '   ',
      requirePatientName: true,
      description: 'Mild cough',
      severity: '3',
    });
    expect(missing.patientName).toBeTruthy();

    const valid = validateSymptomForm({
      patientId: 'PAT-2045',
      patientName: 'Maya Lin',
      requirePatientName: true,
      description: 'Mild cough',
      severity: '3',
    });
    expect(valid).toEqual({});
  });

  it('catches empty description and out-of-range severity', () => {
    const errors = validateSymptomForm({
      patientId: 'PAT-1001',
      description: '   ',
      severity: '12',
    });
    expect(errors.description).toBeTruthy();
    expect(errors.severity).toBeTruthy();
  });
});

describe('formatPatientDisplay', () => {
  it('pairs patient name with ID when available', () => {
    expect(formatPatientDisplay('PAT-1001', 'Maya Lin')).toBe('Maya Lin (PAT-1001)');
    expect(formatPatientDisplay('PAT-1001', null)).toBe('PAT-1001');
  });
});

describe('getSeverityMeta', () => {
  it('classifies mild, moderate, and severe bands', () => {
    expect(getSeverityMeta(2)).toEqual({ label: 'Mild', tone: 'mild' });
    expect(getSeverityMeta(5)).toEqual({ label: 'Moderate', tone: 'moderate' });
    expect(getSeverityMeta(9)).toEqual({ label: 'Severe', tone: 'severe' });
  });
});

describe('buildThirtyDaySeries', () => {
  it('generates 30 continuous UTC slots and maps daily averages', () => {
    const ref = new Date('2026-12-01T10:00:00.000Z');
    const slots = buildThirtyDaySeries(
      [
        {
          date: '2026-11-30',
          averageSeverity: 6.5,
          minSeverity: 5,
          maxSeverity: 8,
          count: 2,
        },
        {
          date: '2026-12-01',
          averageSeverity: 3,
          minSeverity: 3,
          maxSeverity: 3,
          count: 1,
        },
      ],
      ref,
      30
    );

    expect(slots).toHaveLength(30);
    expect(slots[0].date).toBe('2026-11-02');
    expect(slots[28].averageSeverity).toBe(6.5);
    expect(slots[29].date).toBe('2026-12-01');
    expect(slots[29].averageSeverity).toBe(3);
    expect(slots[0].averageSeverity).toBeNull();
  });
});
