import type { SymptomLog } from '../types/symptom';
import {
  formatDisplayTimestamp,
  formatPatientDisplay,
  getSeverityMeta,
} from '../utils/trendUtils';

interface SymptomTableProps {
  patientId: string;
  patientName: string | null;
  logs: SymptomLog[];
  isLoading: boolean;
  loadError: string | null;
  highlightedLogId: string | null;
  onRetry: () => void;
}

export function SymptomTable({
  patientId,
  patientName,
  logs,
  isLoading,
  loadError,
  highlightedLogId,
  onRetry,
}: SymptomTableProps) {
  const patientLabel = formatPatientDisplay(patientId, patientName);

  return (
    <section className="card table-card" aria-labelledby="symptom-history-heading">
      <div className="card-header">
        <div>
          <h2 id="symptom-history-heading">Symptom History Log</h2>
          <p className="card-subtitle">
            Chronological entries for <strong>{patientLabel}</strong> (oldest
            first, latest entry at the bottom).
          </p>
        </div>
        <span className="count-badge">
          {logs.length} {logs.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {loadError && (
        <div className="alert alert-error" role="alert">
          <div className="alert-content">
            <strong>Could not load symptom logs:</strong> {loadError}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="empty-state" role="status">
          Loading symptom records...
        </div>
      ) : logs.length === 0 ? (
        <div className="empty-state">
          <p>
            No symptom logs recorded yet for <strong>{patientLabel}</strong>.
          </p>
          <p className="helper-text">
            Use the form on the left to record a symptom entry, or load sample
            data to preview trends.
          </p>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="symptom-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Timestamp</th>
                <th scope="col">Symptom Description</th>
                <th scope="col">Severity</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry, index) => {
                const meta = getSeverityMeta(entry.severity);
                const isLatest = entry.id === highlightedLogId;

                return (
                  <tr
                    key={entry.id}
                    className={isLatest ? 'row-highlighted' : undefined}
                  >
                    <td className="col-index">{index + 1}</td>
                    <td className="col-time" title={entry.timestamp}>
                      {formatDisplayTimestamp(entry.timestamp)}
                    </td>
                    <td className="col-description">{entry.description}</td>
                    <td className="col-severity">
                      <span className={`severity-pill tone-${meta.tone}`}>
                        {entry.severity} / 10 &middot; {meta.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
