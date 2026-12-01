export interface PatientProfile {
  patientId: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SymptomLog {
  id: string;
  patientId: string;
  patientName?: string;
  description: string;
  severity: number;
  timestamp: string;
  createdAt?: string;
}

export interface CreateSymptomPayload {
  patientId: string;
  patientName?: string;
  description: string;
  severity: number;
  timestamp?: string;
}

export interface CreateSymptomResponse {
  message: string;
  data: SymptomLog;
}

export interface UpsertPatientResponse {
  message: string;
  data: PatientProfile;
}

export interface SymptomsListResponse {
  patientId: string;
  patientName: string | null;
  count: number;
  logs: SymptomLog[];
}

export interface TrendPoint {
  date: string;
  averageSeverity: number;
  minSeverity: number;
  maxSeverity: number;
  count: number;
}

export interface TrendSummary {
  totalLogs: number;
  windowLogsCount: number;
  overallAverageSeverity: number | null;
  windowAverageSeverity: number | null;
  recent7DayAverage: number | null;
  peakSeverity: number | null;
  latestSeverity: number | null;
  latestTimestamp: string | null;
}

export interface TrendsResponse {
  patientId: string;
  patientName: string | null;
  days: number;
  range: {
    start: string;
    end: string;
  };
  points: TrendPoint[];
  summary: TrendSummary;
}
