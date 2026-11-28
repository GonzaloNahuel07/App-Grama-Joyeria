import { useState } from 'react';
import { formatMoney } from '../../../shared/lib/money';
import type { TimelineBucket } from '../lib/analyticsUtils';

interface TrendBarChartCardProps {
  buckets: TimelineBucket[];
}

/**
 * Responsive comparative bar chart contrasting sales revenue against expenses/reinvestments over time.
 */
export function TrendBarChartCard({ buckets }: TrendBarChartCardProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const maxCents = Math.max(1, ...buckets.flatMap((b) => [b.revenueCents, b.expensesCents]));

  const selectedBucket =
    buckets.find((b) => b.key === selectedKey) ?? buckets[buckets.length - 1] ?? null;

  return (
    <section className="rounded-2xl border border-line bg-card p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-ink">Ingresos vs Gastos / Reinversión</h2>
          <p className="text-xs text-muted">
            Tocá o pasá sobre cada período para ver el detalle exacto.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-xs bg-ok" />
            Ventas
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-xs bg-accent" />
            Gastos / Reinversión
          </span>
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-center text-xs text-muted">
          Todavía no hay ventas confirmadas ni gastos registrados en este período.
        </div>
      ) : (
        <>
          {selectedBucket ? (
            <div className="rounded-xl border border-line bg-surface px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-ink">Período: {selectedBucket.label}</span>
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className="text-ok font-semibold">
                  Ventas: {formatMoney(selectedBucket.revenueCents)}
                </span>
                <span className="text-accent font-semibold">
                  Gastos: {formatMoney(selectedBucket.expensesCents)}
                </span>
                <span className="font-bold text-ink">
                  Neto: {formatMoney(selectedBucket.revenueCents - selectedBucket.expensesCents)}
                </span>
              </div>
            </div>
          ) : null}

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[280px] flex items-end justify-between gap-2 sm:gap-3 h-44 pt-4 px-1 border-b border-line">
              {buckets.map((bucket) => {
                const revHeight = Math.round((bucket.revenueCents / maxCents) * 100);
                const expHeight = Math.round((bucket.expensesCents / maxCents) * 100);
                const isSelected = selectedBucket?.key === bucket.key;

                return (
                  <button
                    key={bucket.key}
                    type="button"
                    onMouseEnter={() => setSelectedKey(bucket.key)}
                    onClick={() => setSelectedKey(bucket.key)}
                    className={`flex-1 min-w-[36px] h-full flex flex-col justify-end items-center gap-1.5 rounded-t-lg px-1 transition cursor-pointer ${
                      isSelected ? 'bg-surface/80' : 'hover:bg-surface/50'
                    }`}
                  >
                    <div className="w-full h-32 flex items-end justify-center gap-1">
                      <div
                        className="w-3 sm:w-4 rounded-t bg-ok transition-all"
                        style={{
                          height: `${bucket.revenueCents > 0 ? Math.max(6, revHeight) : 2}%`,
                          opacity: bucket.revenueCents > 0 ? 1 : 0.15,
                        }}
                        title={`Ventas ${bucket.label}: ${formatMoney(bucket.revenueCents)}`}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t bg-accent transition-all"
                        style={{
                          height: `${bucket.expensesCents > 0 ? Math.max(6, expHeight) : 2}%`,
                          opacity: bucket.expensesCents > 0 ? 1 : 0.15,
                        }}
                        title={`Gastos ${bucket.label}: ${formatMoney(bucket.expensesCents)}`}
                      />
                    </div>
                    <span className="text-xs text-muted truncate max-w-full pb-1">
                      {bucket.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
