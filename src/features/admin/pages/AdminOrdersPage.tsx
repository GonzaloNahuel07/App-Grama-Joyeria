import {
  CheckCircle2,
  MessageCircle,
  MessageSquarePlus,
  PackageCheck,
  Pin,
  PinOff,
  Plus,
  Receipt,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/useApp';
import { storeService } from '../../../services';
import { formatMoney } from '../../../shared/lib/money';
import type {
  ActivityLog,
  Expense,
  ExpenseCategory,
  Order,
  OrderStatus,
  PartnerNote,
  PartnerProfile,
  Product,
} from '../../../shared/types/domain';
import { buildWhatsAppUrl } from '../../catalog/lib/sellerContext';
import { ExpenseFormModal } from '../../operations/components/ExpenseFormModal';
import { ManualSaleModal } from '../../operations/components/ManualSaleModal';
import { partnerNoteSchema } from '../../operations/lib/operationsSchema';
import {
  calculateOrderProfitCents,
  EXPENSE_CATEGORY_LABELS,
  filterExpenses,
  filterOrders,
  ORDER_STATUS_LABELS,
  summarizeCashflow,
} from '../../operations/lib/operationsUtils';

type OperationsTab = 'orders' | 'expenses' | 'notes';

const STATUS_TABS: Array<{ value: OrderStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'delivered', label: 'Entregados' },
  { value: 'cancelled', label: 'Cancelados' },
];

function statusBadgeClass(status: OrderStatus): string {
  if (status === 'pending') return 'bg-warn-soft text-warn';
  if (status === 'confirmed' || status === 'delivered') return 'bg-ok-soft text-ok';
  return 'bg-danger-soft text-danger';
}

/**
 * Operations workspace: incoming orders, manual sales, expenses/reinvestments, and partner coordination notes.
 */
export function AdminOrdersPage() {
  const { session, publicMeta, refreshBadgeCounts } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: OperationsTab =
    rawTab === 'expenses' ? 'expenses' : rawTab === 'notes' ? 'notes' : 'orders';

  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notes, setNotes] = useState<PartnerNote[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [partners, setPartners] = useState<PartnerProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orderSellerFilter, setOrderSellerFilter] = useState('all');
  const [orderQuery, setOrderQuery] = useState('');

  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<ExpenseCategory | 'all'>(
    'all',
  );
  const [expenseQuery, setExpenseQuery] = useState('');

  const [noteInput, setNoteInput] = useState('');
  const [pinNewNote, setPinNewNote] = useState(false);

  const [showManualSaleModal, setShowManualSaleModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const reloadAll = useCallback(async () => {
    const [
      loadedOrders,
      loadedExpenses,
      loadedNotes,
      loadedActivity,
      loadedProducts,
      loadedPartners,
    ] = await Promise.all([
      storeService.getOrders(),
      storeService.getExpenses(),
      storeService.getPartnerNotes(),
      storeService.getRecentActivity(25),
      storeService.getAdminProducts(),
      storeService.getPartners(),
    ]);

    setOrders(loadedOrders);
    setExpenses(loadedExpenses);
    setNotes(loadedNotes);
    setActivity(loadedActivity);
    setProducts(loadedProducts);
    setPartners(loadedPartners);
    await refreshBadgeCounts();
  }, [refreshBadgeCounts]);

  useEffect(() => {
    let active = true;
    Promise.all([
      storeService.getOrders(),
      storeService.getExpenses(),
      storeService.getPartnerNotes(),
      storeService.getRecentActivity(25),
      storeService.getAdminProducts(),
      storeService.getPartners(),
    ])
      .then(
        async ([
          loadedOrders,
          loadedExpenses,
          loadedNotes,
          loadedActivity,
          loadedProducts,
          loadedPartners,
        ]) => {
          if (!active) return;
          setOrders(loadedOrders);
          setExpenses(loadedExpenses);
          setNotes(loadedNotes);
          setActivity(loadedActivity);
          setProducts(loadedProducts);
          setPartners(loadedPartners);
          await refreshBadgeCounts();
        },
      )
      .catch((error) => {
        if (!active) return;
        setFeedback({
          type: 'err',
          text: error instanceof Error ? error.message : 'No pudimos cargar las operaciones.',
        });
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshBadgeCounts]);

  const cashflow = useMemo(() => summarizeCashflow(orders, expenses), [orders, expenses]);
  const partnerNameMap = useMemo(
    () => new Map(partners.map((p) => [p.sellerSlug, p.fullName])),
    [partners],
  );

  const filteredOrders = useMemo(
    () =>
      filterOrders(orders, {
        status: orderStatusFilter,
        sellerSlug: orderSellerFilter,
        query: orderQuery,
      }),
    [orders, orderStatusFilter, orderSellerFilter, orderQuery],
  );

  const filteredExpenses = useMemo(
    () =>
      filterExpenses(expenses, {
        category: expenseCategoryFilter,
        query: expenseQuery,
      }),
    [expenses, expenseCategoryFilter, expenseQuery],
  );

  function setTab(tab: OperationsTab) {
    if (tab === 'orders') setSearchParams({});
    else setSearchParams({ tab });
  }

  async function handleConfirmOrder(order: Order) {
    setFeedback(null);
    setBusyId(order.id);
    try {
      await storeService.confirmOrder(order.id);
      await reloadAll();
      setFeedback({
        type: 'ok',
        text: `Pedido ${order.orderCode} confirmado y stock descontado.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos confirmar el pedido.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkDelivered(order: Order) {
    setFeedback(null);
    setBusyId(order.id);
    try {
      await storeService.markOrderDelivered(order.id);
      await reloadAll();
      setFeedback({ type: 'ok', text: `${order.orderCode} marcado como entregado.` });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos actualizar la entrega.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelOrder(order: Order) {
    setFeedback(null);
    setBusyId(order.id);
    try {
      const wasConfirmed = order.status === 'confirmed' || order.status === 'delivered';
      await storeService.cancelOrder(order.id);
      setConfirmCancelId(null);
      await reloadAll();
      setFeedback({
        type: 'ok',
        text: wasConfirmed
          ? `${order.orderCode} anulado y unidades devueltas al stock.`
          : `Pedido ${order.orderCode} cancelado.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos cancelar el pedido.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    setFeedback(null);
    setBusyId(expenseId);
    try {
      await storeService.deleteExpense(expenseId);
      setConfirmDeleteExpenseId(null);
      await reloadAll();
      setFeedback({ type: 'ok', text: 'Gasto eliminado del registro.' });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos eliminar el gasto.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateNote(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    const parsed = partnerNoteSchema.safeParse({ message: noteInput });
    if (!parsed.success) {
      setFeedback({
        type: 'err',
        text: parsed.error.issues[0]?.message ?? 'Escribí un mensaje válido.',
      });
      return;
    }

    setBusyId('new-note');
    try {
      await storeService.createPartnerNote(parsed.data.message, pinNewNote);
      setNoteInput('');
      setPinNewNote(false);
      await reloadAll();
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'No pudimos guardar la nota.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePin(note: PartnerNote) {
    setBusyId(note.id);
    try {
      await storeService.togglePinPartnerNote(note.id, !note.isPinned);
      await reloadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteNote(noteId: string) {
    setBusyId(noteId);
    try {
      await storeService.deletePartnerNote(noteId);
      await reloadAll();
    } finally {
      setBusyId(null);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-muted">Cargando pedidos, gastos y notas...</p>;
  }

  return (
    <div className="space-y-5">
      {/* Header & primary actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Pedidos, Ventas, Gastos y Socios</h1>
          <p className="text-sm text-muted">
            Confirmá pedidos del catálogo, registrá ventas directas, controlá reinversiones y
            coordinen en equipo.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink hover:bg-line/40 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Cargar gasto
          </button>
          <button
            type="button"
            onClick={() => setShowManualSaleModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Venta directa
          </button>
        </div>
      </div>

      {/* Operational KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-line bg-card p-3.5">
          <div className="text-xs text-muted">Pendientes</div>
          <div
            className={`text-lg font-bold mt-0.5 ${
              cashflow.pendingCount > 0 ? 'text-warn' : 'text-ink'
            }`}
          >
            {cashflow.pendingCount}
          </div>
          <div className="text-xs text-muted">Por confirmar por WhatsApp</div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3.5">
          <div className="text-xs text-muted">Ventas confirmadas</div>
          <div className="text-lg font-bold mt-0.5">{formatMoney(cashflow.revenueCents)}</div>
          <div className="text-xs text-ok">
            {cashflow.confirmedCount} {cashflow.confirmedCount === 1 ? 'operación' : 'operaciones'}{' '}
            · Ganancia {formatMoney(cashflow.grossProfitCents)}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3.5">
          <div className="text-xs text-muted">Gastos / Reinversión</div>
          <div className="text-lg font-bold mt-0.5">{formatMoney(cashflow.expensesCents)}</div>
          <div className="text-xs text-muted">{expenses.length} egresos cargados</div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3.5">
          <div className="text-xs text-muted">Flujo neto (Caja)</div>
          <div
            className={`text-lg font-bold mt-0.5 ${
              cashflow.netCashflowCents >= 0 ? 'text-ok' : 'text-danger'
            }`}
          >
            {formatMoney(cashflow.netCashflowCents)}
          </div>
          <div className="text-xs text-muted">Ingresos menos egresos</div>
        </div>
      </section>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-ok/30 bg-ok-soft text-ok'
              : 'border-danger/30 bg-danger-soft text-danger'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
            activeTab === 'orders'
              ? 'border-brand bg-brand text-brand-ink'
              : 'border-line bg-card text-ink hover:bg-line/40'
          }`}
        >
          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
          Pedidos y Ventas ({orders.length})
          {cashflow.pendingCount > 0 ? (
            <span className="rounded-full bg-warn px-2 py-0.5 text-xs font-bold text-brand-ink">
              {cashflow.pendingCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
            activeTab === 'expenses'
              ? 'border-brand bg-brand text-brand-ink'
              : 'border-line bg-card text-ink hover:bg-line/40'
          }`}
        >
          Gastos y Reinversiones ({expenses.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('notes')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
            activeTab === 'notes'
              ? 'border-brand bg-brand text-brand-ink'
              : 'border-line bg-card text-ink hover:bg-line/40'
          }`}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Comunicación Socios ({notes.length})
        </button>
      </div>

      {/* TAB 1: ORDERS & MANUAL SALES */}
      {activeTab === 'orders' ? (
        <section className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-col sm:flex-row gap-2 flex-1">
              <div className="relative flex-1 sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  placeholder="Buscar por código, cliente o accesorio..."
                  className="w-full rounded-xl border border-line bg-card py-2 pl-9 pr-3 text-xs outline-none focus:border-brand"
                />
              </div>

              <select
                aria-label="Filtrar por socio"
                value={orderSellerFilter}
                onChange={(e) => setOrderSellerFilter(e.target.value)}
                className="rounded-xl border border-line bg-card px-3 py-2 text-xs outline-none focus:border-brand"
              >
                <option value="all">Todos los socios</option>
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.sellerSlug}>
                    Atiende: {partner.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setOrderStatusFilter(tab.value)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    orderStatusFilter === tab.value
                      ? 'border-brand bg-brand text-brand-ink'
                      : 'border-line bg-card text-ink hover:bg-line/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-6 text-center space-y-1">
              <p className="text-sm font-bold">No hay pedidos o ventas con ese filtro</p>
              <p className="text-xs text-muted">
                Los pedidos enviados desde el catálogo aparecerán acá automáticamente como
                Pendientes.
              </p>
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredOrders.map((order) => {
                const sellerName = partnerNameMap.get(order.sellerSlug) ?? order.sellerSlug;
                const profitCents = calculateOrderProfitCents(order);
                const isBusy = busyId === order.id;

                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-line bg-card p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-ink">
                            {order.orderCode}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(order.status)}`}
                          >
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                          <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-muted">
                            {order.source === 'catalog'
                              ? 'Catálogo'
                              : order.source === 'wholesale'
                                ? 'Mayorista'
                                : 'Venta directa'}
                          </span>
                        </div>
                        <h2 className="text-sm font-bold">
                          {order.customerName}{' '}
                          <span className="font-normal text-xs text-muted">
                            · Atiende {sellerName}
                          </span>
                        </h2>
                      </div>

                      <div className="text-right">
                        <div className="text-base font-bold text-ink">
                          {formatMoney(order.totalCents)}
                        </div>
                        <div className="text-xs text-muted">
                          Ganancia est. {formatMoney(profitCents)}
                        </div>
                      </div>
                    </div>

                    {/* Items & logistics */}
                    <div className="rounded-xl border border-line bg-surface p-3 space-y-1.5 text-xs">
                      <ul className="space-y-1">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-2">
                            <span>
                              <strong>{item.qty}x</strong> {item.productNameSnapshot}
                            </span>
                            <span className="font-semibold">
                              {formatMoney(item.unitPriceCents * item.qty)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="border-t border-line pt-1.5 text-muted flex flex-wrap gap-x-3 gap-y-1">
                        <span>Entrega: {order.deliveryMethod || 'A coordinar'}</span>
                        {order.deliveryAddress ? <span>Zona: {order.deliveryAddress}</span> : null}
                        <span>Pago: {order.paymentMethod || 'A coordinar'}</span>
                      </div>
                      {order.notes ? (
                        <p className="text-muted italic">Nota: {order.notes}</p>
                      ) : null}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-muted">
                        <span>
                          {new Date(order.createdAt).toLocaleDateString('es-AR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {order.customerPhone ? (
                          <a
                            href={buildWhatsAppUrl(
                              order.customerPhone,
                              `Hola ${order.customerName}! Te escribimos por tu pedido ${order.orderCode} de ${publicMeta.settings.businessName}.`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-ink underline"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            WhatsApp cliente
                          </a>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status === 'pending' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmOrder(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Confirmar venta
                          </button>
                        ) : null}

                        {order.status === 'confirmed' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMarkDelivered(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                          >
                            <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Marcar entregado
                          </button>
                        ) : null}

                        {order.status !== 'cancelled' ? (
                          confirmCancelId === order.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleCancelOrder(order)}
                                className="rounded-xl bg-danger px-3 py-2 text-xs font-semibold text-brand-ink cursor-pointer"
                              >
                                {order.status === 'pending'
                                  ? 'Sí, cancelar'
                                  : 'Sí, anular y devolver stock'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="rounded-xl border border-line bg-surface px-2.5 py-2 text-xs font-medium cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(order.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted hover:text-danger cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              {order.status === 'pending' ? 'Cancelar' : 'Anular'}
                            </button>
                          )
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 2: EXPENSES & REINVESTMENTS */}
      {activeTab === 'expenses' ? (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={expenseQuery}
                onChange={(e) => setExpenseQuery(e.target.value)}
                placeholder="Buscar gasto o socio..."
                className="w-full rounded-xl border border-line bg-card py-2 pl-9 pr-3 text-xs outline-none focus:border-brand"
              />
            </div>

            <select
              aria-label="Filtrar categoría de gasto"
              value={expenseCategoryFilter}
              onChange={(e) => setExpenseCategoryFilter(e.target.value as ExpenseCategory | 'all')}
              className="rounded-xl border border-line bg-card px-3 py-2 text-xs outline-none focus:border-brand"
            >
              <option value="all">Todas las categorías</option>
              {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          {filteredExpenses.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-6 text-center space-y-1">
              <p className="text-sm font-bold">Sin gastos registrados con ese filtro</p>
              <p className="text-xs text-muted">
                Cargá cada compra de mercadería, packaging o envío desde «Cargar gasto».
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-line bg-card divide-y divide-line">
              {filteredExpenses.map((expense) => (
                <div
                  key={expense.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-surface border border-line px-2.5 py-0.5 font-medium text-muted">
                        {EXPENSE_CATEGORY_LABELS[expense.category]}
                      </span>
                      <span className="text-muted">
                        {expense.expenseDate} · Cargó{' '}
                        <strong className="text-ink">{expense.createdByName}</strong>
                      </span>
                    </div>
                    <div className="text-sm font-bold text-ink">{expense.description}</div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-sm font-bold text-danger">
                      -{formatMoney(expense.amountCents)}
                    </span>

                    {confirmDeleteExpenseId === expense.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === expense.id}
                          onClick={() => void handleDeleteExpense(expense.id)}
                          className="rounded-lg bg-danger px-2.5 py-1 font-semibold text-brand-ink cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteExpenseId(null)}
                          className="rounded-lg border border-line bg-surface px-2 py-1 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteExpenseId(expense.id)}
                        className="rounded-lg border border-line bg-surface p-1.5 text-muted hover:text-danger cursor-pointer"
                        aria-label="Eliminar gasto"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 3: PARTNER COORDINATION NOTES & ACTIVITY LOG */}
      {activeTab === 'notes' ? (
        <section className="grid gap-5 lg:grid-cols-2 items-start">
          {/* Partner notes */}
          <div className="space-y-3">
            <form
              onSubmit={handleCreateNote}
              className="rounded-2xl border border-line bg-card p-4 space-y-3"
            >
              <label htmlFor="partner-note-input" className="block text-sm font-bold">
                Avisos y recordatorios entre socios
              </label>
              <textarea
                id="partner-note-input"
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={`Escribí un aviso para coordinar con tu socio (publicás como ${session?.partner.fullName ?? 'Socio'})...`}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs outline-none focus:border-brand"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinNewNote}
                    onChange={(e) => setPinNewNote(e.target.checked)}
                    className="rounded border-line"
                  />
                  Fijar arriba en el panel
                </label>

                <button
                  type="submit"
                  disabled={busyId === 'new-note'}
                  className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  Publicar aviso
                </button>
              </div>
            </form>

            {notes.length === 0 ? (
              <div className="rounded-2xl border border-line bg-card p-5 text-xs text-muted text-center">
                No hay avisos guardados todavía.
              </div>
            ) : (
              <div className="space-y-2.5">
                {notes.map((note) => (
                  <article
                    key={note.id}
                    className={`rounded-2xl border p-3.5 space-y-2 text-xs ${
                      note.isPinned ? 'border-warn/40 bg-warn-soft/30' : 'border-line bg-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <strong className="text-ink">{note.authorName}</strong>
                        {note.isPinned ? (
                          <span className="rounded-full bg-warn-soft px-2 py-0.5 font-semibold text-warn">
                            Fijado
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === note.id}
                          onClick={() => void handleTogglePin(note)}
                          className="rounded-lg border border-line bg-card p-1 text-muted hover:text-ink cursor-pointer"
                          title={note.isPinned ? 'Desfijar' : 'Fijar arriba'}
                        >
                          {note.isPinned ? (
                            <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === note.id}
                          onClick={() => void handleDeleteNote(note.id)}
                          className="rounded-lg border border-line bg-card p-1 text-muted hover:text-danger cursor-pointer"
                          aria-label="Eliminar nota"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-ink leading-relaxed">{note.message}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Complete activity history */}
          <div className="rounded-2xl border border-line bg-card p-4 space-y-3">
            <h2 className="text-sm font-bold">Historial completo de movimientos</h2>
            {activity.length === 0 ? (
              <p className="text-xs text-muted">Todavía no hay movimientos registrados.</p>
            ) : (
              <ul className="divide-y divide-line text-xs">
                {activity.map((entry) => (
                  <li key={entry.id} className="py-2.5 flex items-start justify-between gap-2">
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
          </div>
        </section>
      ) : null}

      {showManualSaleModal ? (
        <ManualSaleModal
          products={products}
          partners={partners.filter((p) => p.isActive)}
          defaultSellerSlug={session?.partner.sellerSlug ?? publicMeta.settings.defaultSellerSlug}
          deliveryOptions={publicMeta.settings.shippingMethods.map((m) => m.title)}
          onClose={() => setShowManualSaleModal(false)}
          onCreated={(code) => {
            setShowManualSaleModal(false);
            void reloadAll();
            setFeedback({
              type: 'ok',
              text: `Venta directa ${code} registrada y stock descontado.`,
            });
          }}
        />
      ) : null}

      {showExpenseModal ? (
        <ExpenseFormModal
          onClose={() => setShowExpenseModal(false)}
          onCreated={() => {
            setShowExpenseModal(false);
            void reloadAll();
            setFeedback({
              type: 'ok',
              text: 'Gasto / reinversión registrado correctamente.',
            });
          }}
        />
      ) : null}
    </div>
  );
}
