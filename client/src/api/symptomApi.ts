import type {
  CreateSymptomPayload,
  CreateSymptomResponse,
  PatientProfile,
  SymptomsListResponse,
  TrendsResponse,
  UpsertPatientResponse,
} from '../types/symptom';

export type ApiErrorKind =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT_ERROR'
  | 'SERVER_ERROR';

/**
 * Normalized API error carrying failure category, HTTP status, and field details.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly details?: Record<string, string>;

  constructor(
    message: string,
    kind: ApiErrorKind,
    status?: number,
    details?: Record<string, string>
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.details = details;
  }
}

const REQUEST_TIMEOUT_MS = 10000;

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
      signal: controller.signal,
    });

    let payload: Record<string, unknown> | null = null;
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const serverMessage =
        typeof payload?.error === 'string' && payload.error.trim()
          ? payload.error
          : `Request failed with status ${response.status}.`;
      const details =
        payload?.details && typeof payload.details === 'object'
          ? (payload.details as Record<string, string>)
          : undefined;

      const kind: ApiErrorKind =
        response.status === 400
          ? 'VALIDATION_ERROR'
          : response.status === 404
            ? 'NOT_FOUND'
            : response.status === 409
              ? 'CONFLICT_ERROR'
              : 'SERVER_ERROR';

      throw new ApiError(serverMessage, kind, response.status, details);
    }

    return payload as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'The request timed out. Please check your connection and try again.',
        'TIMEOUT'
      );
    }
    throw new ApiError(
      'Unable to reach the HealthTrack server. Check your network connection and try again.',
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Looks up a registered patient profile by exact patientId. Returns null if not registered yet.
 */
export async function fetchPatientProfile(
  patientId: string
): Promise<PatientProfile | null> {
  const encoded = encodeURIComponent(patientId.trim());
  try {
    return await requestJson<PatientProfile>(`/api/patients/${encoded}`);
  } catch (err) {
    if (err instanceof ApiError && err.kind === 'NOT_FOUND') {
      return null;
    }
    throw err;
  }
}

/**
 * Creates or updates a patient's name for an exact patientId.
 */
export function savePatientProfile(
  patientId: string,
  name: string
): Promise<UpsertPatientResponse> {
  const encoded = encodeURIComponent(patientId.trim());
  return requestJson<UpsertPatientResponse>(`/api/patients/${encoded}`, {
    method: 'PUT',
    body: JSON.stringify({ name: name.trim() }),
  });
}

/**
 * Submits a new symptom log entry for a patient.
 */
export function submitSymptom(
  payload: CreateSymptomPayload
): Promise<CreateSymptomResponse> {
  return requestJson<CreateSymptomResponse>('/api/symptoms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Fetches all symptom logs for a patient sorted in ascending order by timestamp.
 */
export function fetchSymptoms(patientId: string): Promise<SymptomsListResponse> {
  const encoded = encodeURIComponent(patientId.trim());
  return requestJson<SymptomsListResponse>(`/api/symptoms?patientId=${encoded}`);
}

/**
 * Fetches trailing N-day daily average severity trends and summary insights.
 */
export function fetchSeverityTrends(
  patientId: string,
  days = 30
): Promise<TrendsResponse> {
  const encoded = encodeURIComponent(patientId.trim());
  return requestJson<TrendsResponse>(
    `/api/patients/${encoded}/trends?days=${days}`
  );
}
