import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  fetchSeverityTrends,
  fetchSymptoms,
  submitSymptom,
} from './api/symptomApi';
import { SeverityTrendChart } from './components/SeverityTrendChart';
import { SymptomForm } from './components/SymptomForm';
import { SymptomTable } from './components/SymptomTable';
import type { SymptomLog, TrendPoint, TrendSummary } from './types/symptom';

const DEFAULT_PATIENT_ID = 'PAT-1001';

function buildClientSampleEntries(patientId: string) {
  const now = new Date();
  const daysAgoUtc = (days: number, hour: number) =>
    new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - days,
        hour,
        15,
        0,
        0
      )
    ).toISOString();

  return [
    {
      patientId,
      description: 'Mild morning tension headache',
      severity: 4,
      timestamp: daysAgoUtc(26, 8),
    },
    {
      patientId,
      description: 'Afternoon fatigue and mild lightheadedness',
      severity: 5,
      timestamp: daysAgoUtc(21, 14),
    },
    {
      patientId,
      description: 'Throbbing frontal headache with light sensitivity',
      severity: 8,
      timestamp: daysAgoUtc(16, 10),
    },
    {
      patientId,
      description: 'Headache reduced after rest and hydration',
      severity: 5,
      timestamp: daysAgoUtc(16, 18),
    },
    {
      patientId,
      description: 'Brief dizziness upon standing',
      severity: 6,
      timestamp: daysAgoUtc(11, 9),
    },
    {
      patientId,
      description: 'Migraine episode behind right eye',
      severity: 7,
      timestamp: daysAgoUtc(7, 11),
    },
    {
      patientId,
      description: 'Mild residual fatigue, appetite improving',
      severity: 3,
      timestamp: daysAgoUtc(4, 15),
    },
    {
      patientId,
      description: 'Slight neck stiffness, no headache',
      severity: 2,
      timestamp: daysAgoUtc(1, 12),
    },
  ];
}

export function App() {
  const [patientInput, setPatientInput] = useState(DEFAULT_PATIENT_ID);
  const [activePatientId, setActivePatientId] = useState(DEFAULT_PATIENT_ID);
  const [logs, setLogs] = useState<SymptomLog[]>([]);
  const [trendPoints, setTrendPoints] = useState<TrendPoint[]>([]);
  const [trendSummary, setTrendSummary] = useState<TrendSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSeedingSample, setIsSeedingSample] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [highlightedLogId, setHighlightedLogId] = useState<string | null>(null);

  const loadPatientData = useCallback(async (targetPatientId: string) => {
    const trimmed = targetPatientId.trim();
    if (!trimmed) {
      setLogs([]);
      setTrendPoints([]);
      setTrendSummary(null);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const [logsRes, trendsRes] = await Promise.all([
        fetchSymptoms(trimmed),
        fetchSeverityTrends(trimmed, 30),
      ]);

      setLogs(logsRes.logs);
      setTrendPoints(trendsRes.points);
      setTrendSummary(trendsRes.summary);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Unable to fetch patient symptom records.';
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPatientData(activePatientId);
  }, [activePatientId, loadPatientData]);

  async function handleSubmitLog(payload: {
    patientId: string;
    description: string;
    severity: number;
    timestamp?: string;
  }) {
    setIsSubmitting(true);
    try {
      const response = await submitSymptom(payload);
      setHighlightedLogId(response.data.id);
      setPatientInput(payload.patientId);

      if (payload.patientId !== activePatientId) {
        setActivePatientId(payload.patientId);
      } else {
        await loadPatientData(payload.patientId);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handlePatientLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = patientInput.trim();
    if (!trimmed) {
      return;
    }
    setHighlightedLogId(null);
    if (trimmed === activePatientId) {
      void loadPatientData(trimmed);
    } else {
      setActivePatientId(trimmed);
    }
  }

  async function handleLoadSampleData() {
    setIsSeedingSample(true);
    setLoadError(null);

    try {
      const entries = buildClientSampleEntries(DEFAULT_PATIENT_ID);
      for (const entry of entries) {
        try {
          await submitSymptom(entry);
        } catch (err) {
          if (err instanceof ApiError && err.kind === 'CONFLICT_ERROR') {
            continue;
          }
          throw err;
        }
      }

      setPatientInput(DEFAULT_PATIENT_ID);
      if (activePatientId !== DEFAULT_PATIENT_ID) {
        setActivePatientId(DEFAULT_PATIENT_ID);
      } else {
        await loadPatientData(DEFAULT_PATIENT_ID);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Failed to load sample patient data.'
      );
    } finally {
      setIsSeedingSample(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            HT
          </div>
          <div>
            <h1>HealthTrack</h1>
            <p className="brand-tagline">
              Patient Symptom Tracker &amp; Provider Clinical Overview
            </p>
          </div>
        </div>

        <div className="header-controls">
          <form className="patient-lookup-form" onSubmit={handlePatientLookup}>
            <label htmlFor="header-patient-lookup" className="sr-only">
              Active Patient ID
            </label>
            <input
              id="header-patient-lookup"
              type="text"
              value={patientInput}
              onChange={(e) => setPatientInput(e.target.value)}
              placeholder="Enter Patient ID"
              maxLength={64}
            />
            <button type="submit" className="btn btn-secondary">
              View Patient
            </button>
          </form>

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void handleLoadSampleData()}
            disabled={isSeedingSample || isLoading}
          >
            {isSeedingSample ? 'Loading Sample...' : 'Load Sample (PAT-1001)'}
          </button>
        </div>
      </header>

      <main className="main-grid">
        <div className="left-column">
          <SymptomForm
            patientId={patientInput}
            onPatientIdChange={setPatientInput}
            onSubmitLog={handleSubmitLog}
            isSubmitting={isSubmitting}
          />
        </div>

        <div className="right-column">
          <SeverityTrendChart
            patientId={activePatientId}
            points={trendPoints}
            summary={trendSummary}
            isLoading={isLoading}
          />

          <SymptomTable
            patientId={activePatientId}
            logs={logs}
            isLoading={isLoading}
            loadError={loadError}
            highlightedLogId={highlightedLogId}
            onRetry={() => void loadPatientData(activePatientId)}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
