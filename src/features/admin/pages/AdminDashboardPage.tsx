import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Pin,
  Receipt,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../app/providers/useApp';
import { storeService } from '../../../services';
import { formatMoney } from '../../../shared/lib/money';
import type {
  ActivityLog,
  Category,
  Expense,
  Order,
  PartnerNote,
  PartnerProfile,
  Product,
} from '../../../shared/types/domain';
import { DonutChartCard } from '../../analytics/components/DonutChartCard';
import { PerformanceTablesSection } from '../../analytics/components/PerformanceTablesSection';
import { TrendBarChartCard } from '../../analytics/components/TrendBarChartCard';
import {
  buildCashflowCsv,
  buildDashboardAnalytics,
  resolveDateRange,
  type AnalyticsPeriod,
} from '../../analytics/lib/analyticsUtils';
import { buildShareableCatalogUrl } from '../../catalog/lib/sellerContext';
import { getReplenishmentQueue } from '../../inventory/lib/inventoryUtils';

const PERIOD_OPTIONS: Array<{ value: AnalyticsPeriod; label: string }> = [
  { value: '7d', label: '7 días' },
  { value: 'month', label: 'Este mes' },
  { value: '30d', label: '30 días' },
  { value: 'all', label: 'Todo' },
  { value: 'custom', label: 'Personalizado' },
];

/**
 * Main visual analytics dashboard with period filters, SVG pie/bar charts, rankings, and alerts.
 */
export function AdminDashboardPage() {
  const { session, mode, publicMeta } = useApp();
  const [copied, setCopied] = useState(false);

  const [period, setPeriod] = useState<AnalyticsPeriod>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [partners, setPartners] = useState<PartnerProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notes, setNotes] = useState<PartnerNote[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      storeService.getAdminProducts(),
      storeService.getCategories(),
      storeService.getPartners(),
      storeService.getOrders(),
      storeService.getExpenses(),
      storeService.getPartnerNotes(),
      storeService.getRecentActivity(8),
    ])
      .then(
        ([
          loadedProducts,
          loadedCategories,
          loadedPartners,
          loadedOrders,
          loadedExpenses,
          loadedNotes,
          loadedActivity,
        ]) => {
          if (!active) return;
          setProducts(loadedProducts);
          setCategories(loadedCategories);
          setPartners(loadedPartners);
          setOrders(loadedOrders);
          setExpenses(loadedExpenses);
          setNotes(loadedNotes);
          setActivity(loadedActivity);
        },
      )
      .catch(() => {
        // Keep empty safe defaults if initial fetch fails.
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const range = useMemo(
    () => resolveDateRange(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  const analytics = useMemo(
    () =>
      buildDashboardAnalytics({
        orders,
        expenses,
        products,
        categories,
        partners,
        range,
      }),
    [orders, expenses, products, categories, partners, range],
  );

  if (!session) return null;

  const myShareUrl = buildShareableCatalogUrl(window.location.origin, session.partner.sellerSlug);
  const replenishmentQueue = getReplenishmentQueue(products);
  const pinnedNotes = notes.filter((n) => n.isPinned);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(myShareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked outside secure contexts.
    }
  }

  function handleExportCsv() {
    const csv = buildCashflowCsv(analytics);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grama-resumen-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header + connection status */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Dashboard · {publicMeta.settings.businessName}
          </h1>
          <p className="text-sm text-muted">
            Sesión de <strong className="text-ink">{session.partner.fullName}</strong> · Control
            visual de ventas, gastos y stock.
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 self-start rounded-xl border px-3 py-1.5 text-xs font-semibold ${
            mode === 'supabase'
              ? 'border-ok/30 bg-ok-soft text-ok'
              : 'border-warn/30 bg-warn-soft text-warn'
          }`}
        >
          {mode === 'supabase' ? (
            <Cloud className="h-4 w-4" aria-hidden="true" />
          ) : (
            <HardDrive className="h-4 w-4" aria-hidden="true" />
          )}
          {mode === 'supabase' ? 'Supabase conectado' : 'Modo Local'}
        </div>
      </div>

      {/* Period filter bar + CSV export */}
      <section className="rounded-2xl border border-line bg-card p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriod(opt.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                period === opt.value
                  ? 'border-brand bg-brand text-brand-ink'
                  : 'border-line bg-surface text-ink hover:bg-line/40'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {period === 'custom' ? (
            <>
              <input
                type="date"
                aria-label="Fecha desde"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-brand"
              />
              <span className="text-xs text-muted">a</span>
              <input
                type="date"
                aria-label="Fecha hasta"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-brand"
              />
            </>
          ) : null}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-line/40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar CSV
          </button>
        </div>
      </section>

      {/* Actionable alerts */}
      {analytics.pendingOrdersCount > 0 || replenishmentQueue.length > 0 ? (
        <section className="grid gap-3 md:grid-cols-2">
          {analytics.pendingOrdersCount > 0 ? (
            <div className="rounded-2xl border border-warn/30 bg-warn-soft/40 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Receipt className="h-5 w-5 shrink-0 text-warn mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    {analytics.pendingOrdersCount}{' '}
                    {analytics.pendingOrdersCount === 1
                      ? 'pedido pendiente por confirmar'
                      : 'pedidos pendientes por confirmar'}
                  </h2>
                  <p className="text-xs text-muted">
                    Confirmalo al cerrar por WhatsApp para descontar stock.
                  </p>
                </div>
              </div>
              <Link
                to="/admin/pedidos"
                className="shrink-0 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-ink"
              >
                Revisar →
              </Link>
            </div>
          ) : null}

          {replenishmentQueue.length > 0 ? (
            <div className="rounded-2xl border border-danger/30 bg-danger-soft/40 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-danger mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    {replenishmentQueue.length}{' '}
                    {replenishmentQueue.length === 1
                      ? 'accesorio por debajo del mínimo'
                      : 'accesorios por debajo del mínimo'}
                  </h2>
                  <p className="text-xs text-muted">
                    {replenishmentQueue
                      .slice(0, 2)
                      .map((p) => `${p.name} (${p.stockQty} u.)`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <Link
                to="/admin/stock?tab=restock"
                className="shrink-0 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-ink"
              >
                Reponer →
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Pinned partner coordination notes */}
      {pinnedNotes.length > 0 ? (
        <section className="rounded-2xl border border-line bg-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              <Pin className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
              Avisos fijados entre socios
            </h2>
            <Link to="/admin/pedidos?tab=notes" className="text-xs font-semibold underline">
              Abrir notas
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {pinnedNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-xl border border-warn/30 bg-warn-soft/25 px-3 py-2 text-xs"
              >
                <strong className="text-ink">{note.authorName}:</strong>{' '}
                <span className="text-ink">{note.message}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-muted">Calculando métricas del período...</p>
      ) : (
        <>
          {/* KPIs */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-line bg-card p-4">
              <div className="text-xs text-muted">Ingresos (Ventas)</div>
              <div className="text-lg font-bold mt-1 tabular-nums">
                {formatMoney(analytics.revenueCents)}
              </div>
              <div className="text-xs text-muted mt-0.5">
                {analytics.confirmedOrdersCount} ventas · Ticket{' '}
                {formatMoney(analytics.averageTicketCents)}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-card p-4">
              <div className="text-xs text-muted">Ganancia bruta</div>
              <div className="text-lg font-bold mt-1 tabular-nums text-ok">
                {formatMoney(analytics.grossProfitCents)}
              </div>
              <div className="text-xs text-muted mt-0.5">
                Margen promedio {analytics.grossMarginPercent}%
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-card p-4">
              <div className="text-xs text-muted">Gastos / Reinversión</div>
              <div className="text-lg font-bold mt-1 tabular-nums text-accent">
                {formatMoney(analytics.expensesCents)}
              </div>
              <div className="text-xs text-muted mt-0.5">
                {analytics.periodExpenses.length} egresos en período
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-card p-4">
              <div className="text-xs text-muted">Flujo neto / Capital</div>
              <div
                className={`text-lg font-bold mt-1 tabular-nums ${
                  analytics.netCashflowCents >= 0 ? 'text-ok' : 'text-danger'
                }`}
              >
                {formatMoney(analytics.netCashflowCents)}
              </div>
              <div className="text-xs text-muted mt-0.5">
                Stock al costo: {formatMoney(analytics.inventoryCostCapitalCents)}
              </div>
            </div>
          </section>

          {/* Bar comparison chart */}
          <TrendBarChartCard buckets={analytics.timelineBuckets} />

          {/* Donut charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <DonutChartCard
              title="Distribución de gastos y reinversiones"
              subtitle="En qué se invirtió o gastó durante el período seleccionado."
              emptyMessage="No hay gastos registrados en este período."
              totalLabel="Total gastos"
              slices={analytics.expenseSlices}
            />

            <DonutChartCard
              title="Ventas por socio"
              subtitle={`Catálogo ${formatMoney(analytics.catalogSalesCents)} · Directa ${formatMoney(analytics.manualSalesCents)}`}
              emptyMessage="Todavía no hay ventas confirmadas en este período."
              totalLabel="Facturado"
              slices={analytics.sellerSlices}
            />
          </div>

          {/* Product and category tables */}
          <PerformanceTablesSection
            topProducts={analytics.topProducts}
            categoryPerformance={analytics.categoryPerformance}
          />
        </>
      )}

      {/* Quick link + activity */}
      <div className="grid gap-4 lg:grid-cols-5 items-start">
        <section className="lg:col-span-2 rounded-2xl border border-line bg-card p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold">Tu link para compartir</h2>
            <p className="text-xs text-muted">
              Pedidos directo a tu WhatsApp ({session.partner.whatsappNumber || 'sin cargar'}).
            </p>
          </div>
          <input
            type="text"
            readOnly
            value={myShareUrl}
            aria-label="Tu link de catálogo compartible"
            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
            <Link
              to={`/?v=${encodeURIComponent(session.partner.sellerSlug)}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-line/40"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Probar
            </Link>
          </div>
        </section>

        <section className="lg:col-span-3 rounded-2xl border border-line bg-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Actividad reciente entre socios</h2>
            <Link
              to="/admin/pedidos?tab=notes"
              className="text-xs font-semibold underline text-muted"
            >
              Ver historial completo
            </Link>
          </div>

          {activity.length === 0 ? (
            <p className="text-xs text-muted">Todavía no hay movimientos registrados.</p>
          ) : (
            <ul className="divide-y divide-line text-xs">
              {activity.map((entry) => (
                <li key={entry.id} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <strong className="text-ink">{entry.actorName}</strong>{' '}
                    <span className="text-muted">· {entry.summary}</span>
                  </div>
                  <span className="shrink-0 text-muted">
                    {new Date(entry.createdAt).toLocaleDateString('es-AR', {
                      day: '2-digit',
                      month: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
