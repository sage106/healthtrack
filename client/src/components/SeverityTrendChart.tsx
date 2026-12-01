import { useMemo, useState } from 'react';
import type { TrendPoint, TrendSummary } from '../types/symptom';
import {
  buildThirtyDaySeries,
  formatPatientDisplay,
  type ChartDaySlot,
} from '../utils/trendUtils';

interface SeverityTrendChartProps {
  patientId: string;
  patientName: string | null;
  points: TrendPoint[];
  summary: TrendSummary | null;
  isLoading: boolean;
}

const SVG_WIDTH = 720;
const SVG_HEIGHT = 260;
const MARGIN = { top: 20, right: 24, bottom: 38, left: 42 };
const PLOT_WIDTH = SVG_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;
const Y_TICKS = [1, 3, 5, 7, 10] as const;

function xForIndex(index: number, total: number): number {
  if (total <= 1) {
    return MARGIN.left + PLOT_WIDTH / 2;
  }
  return MARGIN.left + (index / (total - 1)) * PLOT_WIDTH;
}

function yForSeverity(severity: number): number {
  const clamped = Math.min(10, Math.max(1, severity));
  const ratio = (clamped - 1) / 9;
  return MARGIN.top + PLOT_HEIGHT - ratio * PLOT_HEIGHT;
}

export function SeverityTrendChart({
  patientId,
  patientName,
  points,
  summary,
  isLoading,
}: SeverityTrendChartProps) {
  const [hoveredSlot, setHoveredSlot] = useState<ChartDaySlot | null>(null);
  const patientLabel = formatPatientDisplay(patientId, patientName);

  const slots = useMemo(() => buildThirtyDaySeries(points), [points]);

  const activePoints = useMemo(
    () =>
      slots
        .map((slot, index) => ({ slot, index }))
        .filter(
          (item): item is { slot: ChartDaySlot & { averageSeverity: number }; index: number } =>
            item.slot.averageSeverity !== null
        ),
    [slots]
  );

  const polylinePoints = useMemo(
    () =>
      activePoints
        .map(
          ({ slot, index }) =>
            `${xForIndex(index, slots.length).toFixed(1)},${yForSeverity(slot.averageSeverity).toFixed(1)}`
        )
        .join(' '),
    [activePoints, slots.length]
  );

  const xAxisTickIndices = useMemo(() => {
    const last = slots.length - 1;
    return [0, 7, 14, 21, last].filter((idx) => idx >= 0 && idx < slots.length);
  }, [slots.length]);

  return (
    <section className="card chart-card" aria-labelledby="trend-chart-heading">
      <div className="card-header">
        <div>
          <h2 id="trend-chart-heading">30-Day Severity Trend &amp; Provider Insights</h2>
          <p className="card-subtitle">
            Daily average symptom severity (1–10) for{' '}
            <strong>{patientLabel}</strong> over the last 30 days.
          </p>
        </div>
      </div>

      <div className="insights-grid" aria-label="Provider clinical summary">
        <div className="insight-tile">
          <span className="insight-label">Total Logged Entries</span>
          <strong className="insight-value">{summary?.totalLogs ?? 0}</strong>
        </div>
        <div className="insight-tile">
          <span className="insight-label">30-Day Avg Severity</span>
          <strong className="insight-value">
            {summary?.windowAverageSeverity !== null &&
            summary?.windowAverageSeverity !== undefined
              ? `${summary.windowAverageSeverity} / 10`
              : '—'}
          </strong>
        </div>
        <div className="insight-tile">
          <span className="insight-label">7-Day Avg Severity</span>
          <strong className="insight-value">
            {summary?.recent7DayAverage !== null &&
            summary?.recent7DayAverage !== undefined
              ? `${summary.recent7DayAverage} / 10`
              : '—'}
          </strong>
        </div>
        <div className="insight-tile">
          <span className="insight-label">Peak / Latest Severity</span>
          <strong className="insight-value">
            {summary?.peakSeverity !== null && summary?.peakSeverity !== undefined
              ? `${summary.peakSeverity} / ${summary.latestSeverity ?? '—'}`
              : '—'}
          </strong>
        </div>
      </div>

      {isLoading ? (
        <div className="empty-state">Generating 30-day trend chart...</div>
      ) : activePoints.length === 0 ? (
        <div className="empty-state">
          No symptom logs found in the last 30 days for{' '}
          <strong>{patientLabel}</strong>. Add entries to plot the
          severity trend line.
        </div>
      ) : (
        <div className="chart-wrapper">
          <div className="chart-tooltip-bar" aria-live="polite">
            {hoveredSlot ? (
              <span>
                <strong>{hoveredSlot.date}</strong> &middot; Avg severity:{' '}
                <strong>{hoveredSlot.averageSeverity} / 10</strong> (
                {hoveredSlot.count}{' '}
                {hoveredSlot.count === 1 ? 'log' : 'logs'}, range{' '}
                {hoveredSlot.minSeverity}–{hoveredSlot.maxSeverity})
              </span>
            ) : (
              <span className="helper-text">
                Hover or focus a point on the chart to inspect daily average
                severity details.
              </span>
            )}
          </div>

          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="trend-svg"
            role="img"
            aria-label={`Line chart of average symptom severity over the last 30 days for ${patientId}`}
          >
            {/* Horizontal grid lines & Y-axis labels */}
            {Y_TICKS.map((tick) => {
              const y = yForSeverity(tick);
              return (
                <g key={tick}>
                  <line
                    x1={MARGIN.left}
                    y1={y}
                    x2={SVG_WIDTH - MARGIN.right}
                    y2={y}
                    className="chart-gridline"
                  />
                  <text
                    x={MARGIN.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="chart-axis-text"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Axes */}
            <line
              x1={MARGIN.left}
              y1={MARGIN.top}
              x2={MARGIN.left}
              y2={SVG_HEIGHT - MARGIN.bottom}
              className="chart-axis-line"
            />
            <line
              x1={MARGIN.left}
              y1={SVG_HEIGHT - MARGIN.bottom}
              x2={SVG_WIDTH - MARGIN.right}
              y2={SVG_HEIGHT - MARGIN.bottom}
              className="chart-axis-line"
            />

            {/* X-axis labels */}
            {xAxisTickIndices.map((idx) => {
              const slot = slots[idx];
              const x = xForIndex(idx, slots.length);
              return (
                <text
                  key={slot.date}
                  x={x}
                  y={SVG_HEIGHT - 12}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {slot.shortLabel}
                </text>
              );
            })}

            {/* Trend line */}
            {activePoints.length > 1 && (
              <polyline
                fill="none"
                points={polylinePoints}
                className="chart-line"
              />
            )}

            {/* Data point markers */}
            {activePoints.map(({ slot, index }) => {
              const cx = xForIndex(index, slots.length);
              const cy = yForSeverity(slot.averageSeverity);
              const isActive = hoveredSlot?.date === slot.date;

              return (
                <g key={slot.date}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isActive ? 7 : 5}
                    className={`chart-dot ${isActive ? 'is-active' : ''}`}
                    tabIndex={0}
                    aria-label={`${slot.date}: average severity ${slot.averageSeverity} out of 10 from ${slot.count} log(s)`}
                    onMouseEnter={() => setHoveredSlot(slot)}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onFocus={() => setHoveredSlot(slot)}
                    onBlur={() => setHoveredSlot(null)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}
