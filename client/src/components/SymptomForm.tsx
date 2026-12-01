import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../api/symptomApi';
import {
  getSeverityMeta,
  validateSymptomForm,
  type FormValidationErrors,
} from '../utils/trendUtils';

interface SymptomFormProps {
  patientId: string;
  resolvedPatientName: string | null;
  isCheckingPatient: boolean;
  onPatientIdChange: (nextId: string) => void;
  onSubmitLog: (payload: {
    patientId: string;
    patientName?: string;
    description: string;
    severity: number;
    timestamp?: string;
  }) => Promise<void>;
  isSubmitting: boolean;
}

const SEVERITY_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function SymptomForm({
  patientId,
  resolvedPatientName,
  isCheckingPatient,
  onPatientIdChange,
  onSubmitLog,
  isSubmitting,
}: SymptomFormProps) {
  const [patientNameInput, setPatientNameInput] = useState('');
  const [description, setDescription] = useState('');
  const [severityInput, setSeverityInput] = useState('5');
  const [customTimestamp, setCustomTimestamp] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FormValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isRegisteredPatient = Boolean(resolvedPatientName);

  useEffect(() => {
    if (resolvedPatientName) {
      setPatientNameInput('');
      setFieldErrors((prev) => ({ ...prev, patientName: undefined }));
    }
  }, [resolvedPatientName]);

  const numericSeverity = Number(severityInput);
  const severityBadge =
    Number.isInteger(numericSeverity) && numericSeverity >= 1 && numericSeverity <= 10
      ? getSeverityMeta(numericSeverity)
      : null;

  async function executeSubmit() {
    setSubmitError(null);
    setSuccessMessage(null);

    const requirePatientName = !isRegisteredPatient;
    const clientErrors = validateSymptomForm({
      patientId,
      patientName: patientNameInput,
      requirePatientName,
      description,
      severity: severityInput,
      timestamp: customTimestamp,
    });

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});

    try {
      await onSubmitLog({
        patientId: patientId.trim(),
        ...(requirePatientName ? { patientName: patientNameInput.trim() } : {}),
        description: description.trim(),
        severity: Number(severityInput.trim()),
        ...(customTimestamp.trim()
          ? { timestamp: new Date(customTimestamp.trim()).toISOString() }
          : {}),
      });

      setDescription('');
      setSeverityInput('5');
      setCustomTimestamp('');
      setPatientNameInput('');
      setSuccessMessage('Symptom log saved and added to the patient record.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details) {
          setFieldErrors(err.details as FormValidationErrors);
        }
        setSubmitError(err.message);
      } else {
        setSubmitError(
          'Unable to save symptom log due to an unexpected error. Please try again.'
        );
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeSubmit();
  }

  return (
    <section className="card form-card" aria-labelledby="log-symptom-heading">
      <div className="card-header">
        <div>
          <h2 id="log-symptom-heading">Log a Symptom</h2>
          <p className="card-subtitle">
            Enter a Patient ID to look up an existing patient or register a new
            one.
          </p>
        </div>
      </div>

      {submitError && (
        <div className="alert alert-error" role="alert" aria-live="assertive">
          <div className="alert-content">
            <strong>Submission failed:</strong> {submitError}
          </div>
          <div className="alert-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void executeSubmit()}
              disabled={isSubmitting}
            >
              Retry
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSubmitError(null)}
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {successMessage && (
        <div className="alert alert-success" role="status" aria-live="polite">
          <span>{successMessage}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss confirmation"
          >
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="symptom-form">
        <div className="form-group">
          <div className="label-row">
            <label htmlFor="patient-id-input">
              Patient ID <span className="required-mark">*</span>
            </label>
            {isCheckingPatient && (
              <span className="helper-text">Looking up ID...</span>
            )}
          </div>
          <input
            id="patient-id-input"
            name="patientId"
            type="text"
            value={patientId}
            onChange={(e) => {
              onPatientIdChange(e.target.value);
              setFieldErrors((prev) => ({ ...prev, patientId: undefined }));
            }}
            placeholder="e.g. PAT-1001"
            maxLength={64}
            aria-invalid={Boolean(fieldErrors.patientId)}
            aria-describedby={fieldErrors.patientId ? 'patient-id-error' : undefined}
          />
          {fieldErrors.patientId && (
            <p id="patient-id-error" className="field-error">
              {fieldErrors.patientId}
            </p>
          )}
        </div>

        {isRegisteredPatient ? (
          <div className="patient-resolved-box" role="status">
            <span className="patient-resolved-label">Registered Patient</span>
            <strong className="patient-resolved-name">{resolvedPatientName}</strong>
          </div>
        ) : (
          <div className="form-group">
            <div className="label-row">
              <label htmlFor="patient-name-input">
                Patient Name <span className="required-mark">*</span>
              </label>
              <span className="helper-text">Required for new Patient IDs</span>
            </div>
            <input
              id="patient-name-input"
              name="patientName"
              type="text"
              value={patientNameInput}
              onChange={(e) => {
                setPatientNameInput(e.target.value);
                setFieldErrors((prev) => ({ ...prev, patientName: undefined }));
              }}
              placeholder="e.g. Maya Lin"
              maxLength={100}
              aria-invalid={Boolean(fieldErrors.patientName)}
              aria-describedby={
                fieldErrors.patientName ? 'patient-name-error' : undefined
              }
            />
            {fieldErrors.patientName && (
              <p id="patient-name-error" className="field-error">
                {fieldErrors.patientName}
              </p>
            )}
          </div>
        )}

        <div className="form-group">
          <div className="label-row">
            <label htmlFor="description-input">
              Symptom Description <span className="required-mark">*</span>
            </label>
            <span className="char-count">{description.trim().length} / 500</span>
          </div>
          <textarea
            id="description-input"
            name="description"
            rows={3}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setFieldErrors((prev) => ({ ...prev, description: undefined }));
              setSuccessMessage(null);
            }}
            placeholder="Describe your symptom, location, or triggers (e.g., Persistent throbbing headache behind left eye)"
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={
              fieldErrors.description ? 'description-error' : undefined
            }
          />
          {fieldErrors.description && (
            <p id="description-error" className="field-error">
              {fieldErrors.description}
            </p>
          )}
        </div>

        <div className="form-group">
          <div className="label-row">
            <label htmlFor="severity-number-input">
              Severity (1 = Minimal, 10 = Severe){' '}
              <span className="required-mark">*</span>
            </label>
            {severityBadge && (
              <span className={`severity-pill tone-${severityBadge.tone}`}>
                {numericSeverity} / 10 &middot; {severityBadge.label}
              </span>
            )}
          </div>

          <div
            className="severity-scale"
            role="group"
            aria-label="Quick severity selector from 1 to 10"
          >
            {SEVERITY_STEPS.map((level) => {
              const active = Number(severityInput) === level;
              const meta = getSeverityMeta(level);
              return (
                <button
                  key={level}
                  type="button"
                  className={`scale-btn tone-${meta.tone} ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    setSeverityInput(String(level));
                    setFieldErrors((prev) => ({ ...prev, severity: undefined }));
                  }}
                  aria-pressed={active}
                >
                  {level}
                </button>
              );
            })}
          </div>

          <div className="severity-input-row">
            <input
              id="severity-number-input"
              name="severity"
              type="number"
              min={1}
              max={10}
              step={1}
              value={severityInput}
              onChange={(e) => {
                setSeverityInput(e.target.value);
                setFieldErrors((prev) => ({ ...prev, severity: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.severity)}
              aria-describedby={fieldErrors.severity ? 'severity-error' : undefined}
            />
            <span className="helper-text">Whole number from 1 to 10</span>
          </div>
          {fieldErrors.severity && (
            <p id="severity-error" className="field-error">
              {fieldErrors.severity}
            </p>
          )}
        </div>

        <div className="form-group">
          <div className="label-row">
            <label htmlFor="timestamp-input">Date &amp; Time (Optional)</label>
            <span className="helper-text">Leave blank for current time</span>
          </div>
          <input
            id="timestamp-input"
            name="timestamp"
            type="datetime-local"
            value={customTimestamp}
            onChange={(e) => {
              setCustomTimestamp(e.target.value);
              setFieldErrors((prev) => ({ ...prev, timestamp: undefined }));
            }}
            aria-invalid={Boolean(fieldErrors.timestamp)}
            aria-describedby={fieldErrors.timestamp ? 'timestamp-error' : undefined}
          />
          {fieldErrors.timestamp && (
            <p id="timestamp-error" className="field-error">
              {fieldErrors.timestamp}
            </p>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Saving Symptom Log...' : 'Save Symptom Entry'}
        </button>
      </form>
    </section>
  );
}
