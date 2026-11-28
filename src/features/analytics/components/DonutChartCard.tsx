import { useState } from 'react';
import { formatMoney } from '../../../shared/lib/money';
import type { ChartSlice } from '../lib/analyticsUtils';

interface DonutChartCardProps {
  title: string;
  subtitle: string;
  emptyMessage: string;
  totalLabel: string;
  slices: ChartSlice[];
}

const RADIUS = 36;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Interactive zero-dependency SVG donut chart with accessible legend and touch/hover inspection.
 */
export function DonutChartCard({
  title,
  subtitle,
  emptyMessage,
  totalLabel,
  slices,
}: DonutChartCardProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const totalCents = slices.reduce((sum, slice) => sum + slice.amountCents, 0);
  const activeSlice = slices.find((s) => s.key === selectedKey) ?? null;

  const segments = slices.reduce<Array<ChartSlice & { dashLength: number; offset: number }>>(
    (acc, slice) => {
      const prevUsed = acc.reduce((sum, item) => sum + item.dashLength, 0);
      const dashLength = totalCents > 0 ? (slice.amountCents / totalCents) * CIRCUMFERENCE : 0;
      acc.push({ ...slice, dashLength, offset: -prevUsed });
      return acc;
    },
    [],
  );

  return (
    <section className="rounded-2xl border border-line bg-card p-5 space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-sm font-bold text-ink">{title}</h2>
        <p className="text-xs text-muted">{subtitle}</p>
      </div>

      {slices.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-center text-xs text-muted">
          {emptyMessage}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative mx-auto sm:mx-0 h-40 w-40 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={title}>
              <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="#e7e5e4" strokeWidth="14" />
              {segments.map((seg) => {
                const isSelected = activeSlice?.key === seg.key;
                return (
                  <circle
                    key={seg.key}
                    cx="50"
                    cy="50"
                    r={RADIUS}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? 17 : 14}
                    strokeDasharray={`${seg.dashLength} ${CIRCUMFERENCE}`}
                    strokeDashoffset={seg.offset}
                    transform="rotate(-90 50 50)"
                    className="transition-all cursor-pointer"
                    onMouseEnter={() => setSelectedKey(seg.key)}
                    onMouseLeave={() => setSelectedKey(null)}
                    onClick={() => setSelectedKey((prev) => (prev === seg.key ? null : seg.key))}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-xs text-muted truncate max-w-full">
                {activeSlice ? `${activeSlice.percent}%` : totalLabel}
              </span>
              <span className="text-xs font-bold text-ink tabular-nums">
                {formatMoney(activeSlice ? activeSlice.amountCents : totalCents)}
              </span>
            </div>
          </div>

          <ul className="flex-1 space-y-2 text-xs">
            {slices.map((slice) => {
              const isSelected = activeSlice?.key === slice.key;
              return (
                <li key={slice.key}>
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedKey(slice.key)}
                    onMouseLeave={() => setSelectedKey(null)}
                    onClick={() =>
                      setSelectedKey((prev) => (prev === slice.key ? null : slice.key))
                    }
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition cursor-pointer ${
                      isSelected ? 'bg-surface font-semibold' : 'hover:bg-surface/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="truncate text-ink">
                        {slice.label}
                        {slice.count !== undefined ? ` (${slice.count})` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">
                      <strong className="text-ink">{formatMoney(slice.amountCents)}</strong> ·{' '}
                      {slice.percent}%
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
