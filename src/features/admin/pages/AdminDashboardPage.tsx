import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  HardDrive,
  Pin,
  Receipt,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../app/providers/useApp';
import { storeService } from '../../../services';
import { formatMoney } from '../../../shared/lib/money';
import type {
  ActivityLog,
  Expense,
  Order,
  PartnerNote,
  Product,
} from '../../../shared/types/domain';
import { buildShareableCatalogUrl } from '../../catalog/lib/sellerContext';
import { getReplenishmentQueue } from '../../inventory/lib/inventoryUtils';
import { summarizeCashflow } from '../../operations/lib/operationsUtils';

/**
 * Admin dashboard home displaying operational KPIs, alerts, pinned partner notes, and recent activity.
 */
export function AdminDashboardPage() {
  const { session, mode, publicMeta } = useApp();
  const [copied, setCopied] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notes, setNotes] = useState<PartnerNote[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      storeService.getAdminProducts(),
      storeService.getOrders(),
      storeService.getExpenses(),
      storeService.getPartnerNotes(),
      storeService.getRecentActivity(8),
    ])
      .then(([loadedProducts, loadedOrders, loadedExpenses, loadedNotes, loadedActivity]) => {
        if (!active) return;
        setProducts(loadedProducts);
        setOrders(loadedOrders);
        setExpenses(loadedExpenses);
        setNotes(loadedNotes);
        setActivity(loadedActivity);
      })
      .catch(() => {
        // Keep safe defaults if initial fetch fails.
      });

    return () => {
      active = false;
    };
  }, []);

  if (!session) return null;

  const myShareUrl = buildShareableCatalogUrl(window.location.origin, session.partner.sellerSlug);
  const replenishmentQueue = getReplenishmentQueue(products);
  const cashflow = summarizeCashflow(orders, expenses);
  const pinnedNotes = notes.filter((n) => n.isPinned);
  const investedCostCents = products.reduce((sum, p) => sum + p.costCents * p.stockQty, 0);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(myShareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked outside secure contexts.
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Panel de {publicMeta.settings.businessName}
          </h1>
          <p className="text-sm text-muted">
            Sesión iniciada como <strong className="text-ink">{session.partner.fullName}</strong>.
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
          {mode === 'supabase' ? 'Base de datos Supabase conectada' : 'Modo Local (sin Supabase)'}
        </div>
      </div>

      {/* Actionable alerts: pending orders + low stock */}
      {cashflow.pendingCount > 0 || replenishmentQueue.length > 0 ? (
        <section className="grid gap-3 md:grid-cols-2">
          {cashflow.pendingCount > 0 ? (
            <div className="rounded-2xl border border-warn/30 bg-warn-soft/40 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Receipt className="h-5 w-5 shrink-0 text-warn mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    {cashflow.pendingCount}{' '}
                    {cashflow.pendingCount === 1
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
              Abrir tablero de notas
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

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="text-xs text-muted">Ventas confirmadas</div>
          <div className="text-lg font-bold mt-1">{formatMoney(cashflow.revenueCents)}</div>
          <div className="text-xs text-ok mt-0.5">
            Ganancia bruta {formatMoney(cashflow.grossProfitCents)}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="text-xs text-muted">Gastos / Reinversión</div>
          <div className="text-lg font-bold mt-1">{formatMoney(cashflow.expensesCents)}</div>
          <div className="text-xs text-muted mt-0.5">{expenses.length} movimientos</div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="text-xs text-muted">Flujo neto (Caja)</div>
          <div
            className={`text-lg font-bold mt-1 ${
              cashflow.netCashflowCents >= 0 ? 'text-ok' : 'text-danger'
            }`}
          >
            {formatMoney(cashflow.netCashflowCents)}
          </div>
          <div className="text-xs text-muted mt-0.5">Ingresos menos gastos</div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="text-xs text-muted">Capital en stock</div>
          <div className="text-lg font-bold mt-1">{formatMoney(investedCostCents)}</div>
          <div className="text-xs text-muted mt-0.5">
            {products.reduce((s, p) => s + p.stockQty, 0)} unidades disponibles
          </div>
        </div>
      </section>

      {/* Shareable personal catalog link */}
      <section className="rounded-2xl border border-line bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Tu link personalizado para redes sociales</h2>
            <p className="text-xs text-muted">
              Cuando compartas este enlace, los pedidos irán directo a tu WhatsApp (
              {session.partner.whatsappNumber || 'pendiente de cargar en Configuración'}).
            </p>
          </div>
          <Link
            to="/admin/config"
            className="text-xs font-semibold underline text-ink hover:opacity-80"
          >
            Editar WhatsApp y socios
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={myShareUrl}
            aria-label="Tu link de catálogo compartible"
            className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono text-ink"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado' : 'Copiar link'}
          </button>
          <Link
            to={`/?v=${encodeURIComponent(session.partner.sellerSlug)}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-line/40"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Probar link
          </Link>
        </div>
      </section>

      {/* Activity feed */}
      <section className="rounded-2xl border border-line bg-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Actividad reciente entre socios</h2>
          <Link
            to="/admin/pedidos?tab=notes"
            className="text-xs font-semibold underline text-muted"
          >
            Ver todo y dejar avisos
          </Link>
        </div>

        {activity.length === 0 ? (
          <p className="text-xs text-muted">Todavía no hay movimientos registrados.</p>
        ) : (
          <ul className="divide-y divide-line text-xs">
            {activity.map((entry) => (
              <li key={entry.id} className="py-2.5 flex items-start justify-between gap-3">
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
  );
}
