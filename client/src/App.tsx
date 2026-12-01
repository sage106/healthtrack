import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  fetchPatientProfile,
  fetchSeverityTrends,
  fetchSymptoms,
  savePatientProfile,
  submitSymptom,
} from './api/symptomApi';
import { SeverityTrendChart } from './components/SeverityTrendChart';
import { SymptomForm } from './components/SymptomForm';
import { SymptomTable } from './components/SymptomTable';
import type { SymptomLog, TrendPoint, TrendSummary } from './types/symptom';
import { isValidPatientIdFormat } from './utils/trendUtils';

const DEFAULT_PATIENT_ID = 'PAT-1001';
const SAMPLE_PATIENT_NAME = 'Maya Lin';

function buildClientSampleEntries(patientId: string, patientName: string) {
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
      patientName,
      description: 'Mild morning tension headache',
      severity: 4,
      timestamp: daysAgoUtc(26, 8),
    },
    {
      patientId,
      patientName,
      description: 'Afternoon fatigue and mild lightheadedness',
      severity: 5,
      timestamp: daysAgoUtc(21, 14),
    },
    {
      patientId,
      patientName,
      description: 'Throbbing frontal headache with light sensitivity',
      severity: 8,
      timestamp: daysAgoUtc(16, 10),
    },
    {
      patientId,
      patientName,
      description: 'Headache reduced after rest and hydration',
      severity: 5,
      timestamp: daysAgoUtc(16, 18),
    },
    {
      patientId,
      patientName,
      description: 'Brief dizziness upon standing',
      severity: 6,
      timestamp: daysAgoUtc(11, 9),
    },
    {
      patientId,
      patientName,
      description: 'Migraine episode behind right eye',
      severity: 7,
      timestamp: daysAgoUtc(7, 11),
    },
    {
      patientId,
      patientName,
      description: 'Mild residual fatigue, appetite improving',
      severity: 3,
      timestamp: daysAgoUtc(4, 15),
    },
    {
      patientId,
      patientName,
      description: 'Slight neck stiffness, no headache',
      severity: 2,
      timestamp: daysAgoUtc(1, 12),
    },
  ];
}

export function App() {
  const [patientInput, setPatientInput] = useState(DEFAULT_PATIENT_ID);
  const [activePatientId, setActivePatientId] = useState(DEFAULT_PATIENT_ID);
  const [activePatientName, setActivePatientName] = useState<string | null>(null);
  const [formResolvedName, setFormResolvedName] = useState<string | null>(null);
  const [isCheckingPatient, setIsCheckingPatient] = useState(false);

  const [logs, setLogs] = useState<SymptomLog[]>([]);
  const [trendPoints, setTrendPoints] = useState<TrendPoint[]>([]);
  const [trendSummary, setTrendSummary] = useState<TrendSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSeedingSample, setIsSeedingSample] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [highlightedLogId, setHighlightedLogId] = useState<string | null>(null);

  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');
  const [editNameError, setEditNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);

  const loadPatientData = useCallback(async (targetPatientId: string) => {
    const trimmed = targetPatientId.trim();
    if (!trimmed) {
      setLogs([]);
      setTrendPoints([]);
      setTrendSummary(null);
      setActivePatientName(null);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const [logsRes, trendsRes] = await Promise.all([
        fetchSymptoms(trimmed),
        fetchSeverityTrends(trimmed, 30),
      ]);

      const resolvedName = logsRes.patientName ?? trendsRes.patientName ?? null;
      setLogs(logsRes.logs);
      setTrendPoints(trendsRes.points);
      setTrendSummary(trendsRes.summary);
      setActivePatientName(resolvedName);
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
    setIsEditingName(false);
    setEditNameError(null);
    void loadPatientData(activePatientId);
  }, [activePatientId, loadPatientData]);

  // Resolve patient name strictly by patientId as the user types in the form/lookup.
  useEffect(() => {
    const trimmed = patientInput.trim();
    if (!isValidPatientIdFormat(trimmed)) {
      setFormResolvedName(null);
      setIsCheckingPatient(false);
      return;
    }

    let cancelled = false;
    setIsCheckingPatient(true);

    const timerId = setTimeout(async () => {
      try {
        const profile = await fetchPatientProfile(trimmed);
        if (!cancelled) {
          setFormResolvedName(profile?.name ?? null);
        }
      } catch {
        if (!cancelled) {
          setFormResolvedName(null);
        }
      } finally {
        if (!cancelled) {
          setIsCheckingPatient(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [patientInput]);

  async function handleSubmitLog(payload: {
    patientId: string;
    patientName?: string;
    description: string;
    severity: number;
    timestamp?: string;
  }) {
    setIsSubmitting(true);
    try {
      const response = await submitSymptom(payload);
      setHighlightedLogId(response.data.id);
      setPatientInput(payload.patientId);

      const confirmedName = response.data.patientName ?? payload.patientName ?? null;
      if (confirmedName) {
        setFormResolvedName(confirmedName);
        setActivePatientName(confirmedName);
      }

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
    setPatientInput(trimmed);
    setHighlightedLogId(null);
    if (trimmed === activePatientId) {
      void loadPatientData(trimmed);
    } else {
      setActivePatientId(trimmed);
    }
  }

  async function handleSaveEditedName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = editNameValue.trim();
    if (!trimmedName) {
      setEditNameError('Patient name cannot be empty.');
      return;
    }

    setIsSavingName(true);
    setEditNameError(null);
    try {
      const result = await savePatientProfile(activePatientId, trimmedName);
      setActivePatientName(result.data.name);
      if (patientInput.trim() === activePatientId) {
        setFormResolvedName(result.data.name);
      }
      setIsEditingName(false);
    } catch (err) {
      setEditNameError(
        err instanceof ApiError
          ? err.message
          : 'Failed to update patient name.'
      );
    } finally {
      setIsSavingName(false);
    }
  }

  async function handleLoadSampleData() {
    setIsSeedingSample(true);
    setLoadError(null);

    try {
      const entries = buildClientSampleEntries(
        DEFAULT_PATIENT_ID,
        SAMPLE_PATIENT_NAME
      );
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
      setFormResolvedName(SAMPLE_PATIENT_NAME);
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
              Search by Patient ID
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

      <section className="patient-banner" aria-label="Active patient profile">
        <div className="patient-banner-identity">
          <span className="patient-banner-kicker">Opened Patient Record</span>
          <div className="patient-banner-title">
            <strong>
              {activePatientName ?? 'New / Unregistered Patient'}
            </strong>
            <span className="patient-id-chip">{activePatientId}</span>
          </div>
        </div>

        {activePatientName && !isEditingName && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setEditNameValue(activePatientName);
              setEditNameError(null);
              setIsEditingName(true);
            }}
          >
            Edit Name
          </button>
        )}

        {isEditingName && (
          <form className="edit-name-form" onSubmit={handleSaveEditedName}>
            <label htmlFor="edit-patient-name-input" className="sr-only">
              Patient Name
            </label>
            <input
              id="edit-patient-name-input"
              type="text"
              value={editNameValue}
              onChange={(e) => {
                setEditNameValue(e.target.value);
                setEditNameError(null);
              }}
              maxLength={100}
              placeholder="Patient Name"
              aria-invalid={Boolean(editNameError)}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isSavingName}
            >
              {isSavingName ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setIsEditingName(false)}
              disabled={isSavingName}
            >
              Cancel
            </button>
            {editNameError && (
              <span className="field-error">{editNameError}</span>
            )}
          </form>
        )}
      </section>

      <main className="main-grid">
        <div className="left-column">
          <SymptomForm
            patientId={patientInput}
            resolvedPatientName={formResolvedName}
            isCheckingPatient={isCheckingPatient}
            onPatientIdChange={setPatientInput}
            onSubmitLog={handleSubmitLog}
            isSubmitting={isSubmitting}
          />
        </div>

        <div className="right-column">
          <SeverityTrendChart
            patientId={activePatientId}
            patientName={activePatientName}
            points={trendPoints}
            summary={trendSummary}
            isLoading={isLoading}
          />

          <SymptomTable
            patientId={activePatientId}
            patientName={activePatientName}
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
