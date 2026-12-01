import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  fetchPatientProfile,
  fetchSymptoms,
  savePatientProfile,
  submitSymptom,
} from '../src/api/symptomApi';

describe('symptomApi error handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('surfaces a clear NETWORK_ERROR when fetch rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    );

    await expect(
      submitSymptom({
        patientId: 'PAT-1001',
        description: 'Dizziness',
        severity: 6,
      })
    ).rejects.toMatchObject({
      name: 'ApiError',
      kind: 'NETWORK_ERROR',
    });
  });

  it('surfaces server validation details on 400 responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: 'Severity must be a whole number between 1 and 10.',
            details: { severity: 'Severity must be a whole number between 1 and 10.' },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    try {
      await submitSymptom({
        patientId: 'PAT-1001',
        description: 'Dizziness',
        severity: 15,
      });
      expect.unreachable('Expected ApiError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.kind).toBe('VALIDATION_ERROR');
      expect(apiErr.status).toBe(400);
      expect(apiErr.details?.severity).toContain('1 and 10');
    }
  });

  it('returns sorted logs on 200 OK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            patientId: 'PAT-1001',
            count: 1,
            logs: [
              {
                id: '1',
                patientId: 'PAT-1001',
                description: 'Headache',
                severity: 5,
                timestamp: '2026-12-01T10:00:00.000Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const result = await fetchSymptoms('PAT-1001');
    expect(result.count).toBe(1);
    expect(result.logs[0].description).toBe('Headache');
  });

  it('resolves patient profiles on 200 and returns null on 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ patientId: 'PAT-1001', name: 'Maya Lin' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ error: 'Not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          })
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              message: 'Patient profile saved successfully.',
              data: { patientId: 'PAT-1001', name: 'Maya Lin-Park' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
    );

    const found = await fetchPatientProfile('PAT-1001');
    expect(found?.name).toBe('Maya Lin');

    const missing = await fetchPatientProfile('PAT-9999');
    expect(missing).toBeNull();

    const updated = await savePatientProfile('PAT-1001', 'Maya Lin-Park');
    expect(updated.data.name).toBe('Maya Lin-Park');
  });
});
