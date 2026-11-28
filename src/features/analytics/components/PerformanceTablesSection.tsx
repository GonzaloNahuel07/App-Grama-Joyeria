import { formatMoney } from '../../../shared/lib/money';
import { StockHealthBadge } from '../../inventory/components/StockHealthBadge';
import type { CategoryPerformanceRow, ProductPerformanceRow } from '../lib/analyticsUtils';

interface PerformanceTablesSectionProps {
  topProducts: ProductPerformanceRow[];
  categoryPerformance: CategoryPerformanceRow[];
}

/**
 * Responsive tables summarizing top-selling accessories and sales breakdown by category.
 */
export function PerformanceTablesSection({
  topProducts,
  categoryPerformance,
}: PerformanceTablesSectionProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-5 items-start">
      {/* Top selling accessories */}
      <section className="lg:col-span-3 rounded-2xl border border-line bg-card p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-ink">Accesorios más vendidos</h2>
          <p className="text-xs text-muted">
            Ranking por facturación, ganancia estimada y stock actual disponible.
          </p>
        </div>

        {topProducts.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-5 text-center text-xs text-muted">
            No hubo ventas confirmadas en el período elegido.
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="space-y-2.5 sm:hidden">
              {topProducts.slice(0, 8).map((row, idx) => (
                <div
                  key={row.key}
                  className="rounded-xl border border-line bg-surface p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      #{idx + 1} · {row.name}
                    </span>
                    <span className="font-bold text-ink tabular-nums">
                      {formatMoney(row.revenueCents)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                    <span>
                      {row.unitsSold} u. vendidas · Ganancia{' '}
                      <strong className="text-ok">{formatMoney(row.profitCents)}</strong>
                    </span>
                    {row.currentStockQty !== null && row.minStockQty !== null ? (
                      <StockHealthBadge
                        stockQty={row.currentStockQty}
                        minStockQty={row.minStockQty}
                      />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Tablet/Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Accesorio</th>
                    <th className="py-2 px-2 font-semibold text-right">Unid.</th>
                    <th className="py-2 px-2 font-semibold text-right">Facturado</th>
                    <th className="py-2 px-2 font-semibold text-right">Ganancia</th>
                    <th className="py-2 pl-2 font-semibold text-right">Stock hoy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {topProducts.slice(0, 8).map((row, idx) => (
                    <tr key={row.key}>
                      <td className="py-2.5 pr-3 font-medium text-ink">
                        <span className="text-muted mr-1.5">#{idx + 1}</span>
                        {row.name}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums font-semibold">
                        {row.unitsSold}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums font-bold">
                        {formatMoney(row.revenueCents)}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-ok font-semibold">
                        {formatMoney(row.profitCents)}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        {row.currentStockQty !== null && row.minStockQty !== null ? (
                          <StockHealthBadge
                            stockQty={row.currentStockQty}
                            minStockQty={row.minStockQty}
                          />
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Sales by category */}
      <section className="lg:col-span-2 rounded-2xl border border-line bg-card p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-ink">Ventas por categoría</h2>
          <p className="text-xs text-muted">Participación sobre el total facturado.</p>
        </div>

        {categoryPerformance.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-5 text-center text-xs text-muted">
            Sin datos por categoría en el período.
          </div>
        ) : (
          <ul className="space-y-3 text-xs">
            {categoryPerformance.map((cat) => (
              <li key={cat.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {cat.name} <span className="font-normal text-muted">({cat.unitsSold} u.)</span>
                  </span>
                  <span className="tabular-nums font-bold text-ink">
                    {formatMoney(cat.revenueCents)} · {cat.sharePercent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface border border-line/60">
                  <div
                    className="h-full rounded-full bg-brand transition-all"
                    style={{ width: `${Math.max(4, cat.sharePercent)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
