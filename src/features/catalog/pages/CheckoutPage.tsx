import {
  AlertCircle,
  ArrowLeft,
  Bike,
  Check,
  CheckCircle2,
  Copy,
  Gem,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/useApp';
import { useCart } from '../../../app/providers/useCart';
import { storeService } from '../../../services';
import { formatMoney } from '../../../shared/lib/money';
import type { CreatedCatalogOrder } from '../../../shared/types/domain';
import { formatWhatsAppOrderMessage } from '../lib/cartUtils';
import {
  CASH_PAYMENT_METHOD,
  CHECKOUT_PAYMENT_METHODS,
  TRANSFER_PAYMENT_METHOD,
  isUberMotoMethod,
  normalizeShippingMethods,
} from '../lib/checkoutOptions';
import { catalogOrderSchema } from '../lib/orderSchema';
import { buildWhatsAppUrl } from '../lib/sellerContext';
import {
  calculateWholesaleCartSummary,
  formatWholesaleWhatsAppMessage,
  resolveEffectiveUnitPrice,
} from '../lib/wholesaleUtils';

interface SubmittedSummary {
  order: CreatedCatalogOrder;
  whatsappUrl: string;
  messageText: string;
}

/**
 * Customer checkout page supporting retail/wholesale orders, Lomas de Tafí pickup, and Uber Moto payment rules.
 */
export function CheckoutPage() {
  const { publicMeta, activeSeller } = useApp();
  const { items, totalCents, wholesaleAccessCode, setItemQty, removeItem, clearCart } = useCart();
  const [searchParams] = useSearchParams();

  const isWholesaleMode =
    searchParams.get('modo') === 'mayorista' &&
    Boolean(wholesaleAccessCode) &&
    publicMeta.settings.wholesaleEnabled;

  const wholesaleSummary = useMemo(
    () => calculateWholesaleCartSummary(items, publicMeta.settings.wholesaleMinOrderCents),
    [items, publicMeta.settings.wholesaleMinOrderCents],
  );

  const effectiveTotalCents = isWholesaleMode ? wholesaleSummary.wholesaleTotalCents : totalCents;

  const deliveryOptions = useMemo(
    () => normalizeShippingMethods(publicMeta.settings.shippingMethods),
    [publicMeta.settings.shippingMethods],
  );

  const [selectedSellerSlug, setSelectedSellerSlug] = useState<string>(
    activeSeller?.sellerSlug ?? publicMeta.settings.defaultSellerSlug,
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>(TRANSFER_PAYMENT_METHOD);
  const [notes, setNotes] = useState('');
  const [showUberMotoNotice, setShowUberMotoNotice] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedSummary | null>(null);
  const [copiedMessage, setCopiedMessage] = useState(false);

  const selectedDeliveryTitle = deliveryOptions.some((m) => m.title === deliveryMethod)
    ? deliveryMethod
    : (deliveryOptions[0]?.title ?? 'Retiro en Lomas de Tafí');

  const isUberSelected = isUberMotoMethod(selectedDeliveryTitle);
  const effectivePaymentMethod = isUberSelected ? TRANSFER_PAYMENT_METHOD : paymentMethod;
  const depositHalfCents = Math.round(effectiveTotalCents / 2);

  const effectiveSeller =
    publicMeta.sellers.find((s) => s.sellerSlug === selectedSellerSlug) ?? activeSeller;

  function handleSelectDelivery(title: string) {
    setDeliveryMethod(title);
    if (isUberMotoMethod(title)) {
      setPaymentMethod(TRANSFER_PAYMENT_METHOD);
      setShowUberMotoNotice(true);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    if (items.length === 0) {
      setErrorMessage('Agregá al menos un accesorio desde el catálogo antes de enviar.');
      return;
    }

    if (isWholesaleMode && !wholesaleSummary.meetsMinOrder) {
      setErrorMessage(
        `El pedido mayorista requiere un mínimo de ${formatMoney(publicMeta.settings.wholesaleMinOrderCents)}.`,
      );
      return;
    }

    const parsed = catalogOrderSchema.safeParse({
      customerName,
      customerPhone,
      deliveryMethod: selectedDeliveryTitle,
      deliveryAddress,
      paymentMethod: effectivePaymentMethod,
      notes,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Revisá los datos del pedido.');
      return;
    }

    const v = parsed.data;
    if (isUberSelected && v.deliveryAddress.trim().length < 5) {
      setErrorMessage('Ingresá tu dirección para coordinar el envío por Uber Moto.');
      return;
    }

    setIsSubmitting(true);
    try {
      const snapshotItems = [...items];
      const sellerSlug = effectiveSeller?.sellerSlug ?? publicMeta.settings.defaultSellerSlug;

      const created =
        isWholesaleMode && wholesaleAccessCode
          ? await storeService.submitWholesaleOrder({
              accessCode: wholesaleAccessCode,
              sellerSlug,
              customerName: v.customerName,
              customerPhone: v.customerPhone,
              deliveryMethod: v.deliveryMethod,
              deliveryAddress: v.deliveryAddress,
              paymentMethod: v.paymentMethod,
              notes: v.notes,
              items: snapshotItems.map((item) => ({ productId: item.productId, qty: item.qty })),
            })
          : await storeService.submitCatalogOrder({
              sellerSlug,
              customerName: v.customerName,
              customerPhone: v.customerPhone,
              deliveryMethod: v.deliveryMethod,
              deliveryAddress: v.deliveryAddress,
              paymentMethod: v.paymentMethod,
              notes: v.notes,
              items: snapshotItems.map((item) => ({ productId: item.productId, qty: item.qty })),
            });

      const messagePayload = {
        businessName: publicMeta.settings.businessName,
        sellerName: created.sellerName,
        orderCode: created.orderCode,
        items: snapshotItems,
        totalCents: created.totalCents,
        customerName: v.customerName,
        customerPhone: v.customerPhone,
        deliveryMethod: v.deliveryMethod,
        deliveryAddress: v.deliveryAddress,
        paymentMethod: v.paymentMethod,
        notes: v.notes,
      };

      const messageText = isWholesaleMode
        ? formatWholesaleWhatsAppMessage(messagePayload)
        : formatWhatsAppOrderMessage(messagePayload);

      const whatsappUrl = buildWhatsAppUrl(created.whatsappNumber, messageText);
      clearCart();
      setSubmitted({ order: created, whatsappUrl, messageText });

      if (created.whatsappNumber) {
        window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'No pudimos registrar el pedido en este momento.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopySummary() {
    if (!submitted) return;
    try {
      await navigator.clipboard.writeText(submitted.messageText);
      setCopiedMessage(true);
      window.setTimeout(() => setCopiedMessage(false), 2000);
    } catch {
      // Ignore clipboard unavailability.
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <section className="rounded-2xl border border-line bg-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-ok">
            <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-bold text-ink">¡Pedido registrado!</h1>
              <p className="text-xs text-muted">
                Código: <strong className="text-ink">{submitted.order.orderCode}</strong> · Estado:
                Pendiente de confirmación
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-muted">
            Enviá el detalle por WhatsApp a{' '}
            <strong className="text-ink">{submitted.order.sellerName}</strong> para coordinar el
            pago y la entrega.
          </p>

          <pre className="rounded-xl border border-line bg-surface p-3 text-xs whitespace-pre-wrap leading-relaxed text-ink">
            {submitted.messageText}
          </pre>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {submitted.order.whatsappNumber ? (
              <a
                href={submitted.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-brand-ink hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Abrir WhatsApp de {submitted.order.sellerName}
              </a>
            ) : null}

            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-3 text-xs font-semibold text-ink hover:bg-line/40 cursor-pointer"
            >
              {copiedMessage ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}
              {copiedMessage ? 'Copiado' : 'Copiar mensaje'}
            </button>
          </div>

          <Link
            to={isWholesaleMode ? '/mayorista' : '/'}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink pt-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Volver al catálogo
          </Link>
        </section>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-card p-6 text-center space-y-3">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface border border-line text-muted">
          <ShoppingBag className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="text-base font-bold">Tu pedido todavía está vacío</h1>
        <p className="text-xs text-muted">
          Explorá el catálogo y tocá «Sumar» en los accesorios que quieras pedir.
        </p>
        <Link
          to={isWholesaleMode ? '/mayorista' : '/'}
          className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-xs font-semibold text-brand-ink hover:opacity-90"
        >
          Ir al catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {isWholesaleMode ? 'Tu pedido mayorista' : 'Tu pedido'}
          </h1>
          <p className="text-xs text-muted">
            Completá tus datos para que podamos confirmar stock y entrega rápido por WhatsApp.
          </p>
        </div>
        <Link
          to={isWholesaleMode ? '/mayorista' : '/'}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 self-start rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Seguir viendo accesorios
        </Link>
      </div>

      {isWholesaleMode && !wholesaleSummary.meetsMinOrder ? (
        <div
          role="alert"
          className="rounded-xl border border-warn/40 bg-warn-soft/50 px-4 py-3 text-xs font-semibold text-warn"
        >
          Faltan {formatMoney(wholesaleSummary.missingForMinCents)} para alcanzar el mínimo
          mayorista ({formatMoney(publicMeta.settings.wholesaleMinOrderCents)}).
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-5 items-start">
        {/* Cart items */}
        <section className="lg:col-span-2 rounded-2xl border border-line bg-card divide-y divide-line">
          <div className="p-4 text-xs font-bold">Accesorios seleccionados</div>
          {items.map((item) => {
            const { unitPriceCents, isWholesaleApplied } = resolveEffectiveUnitPrice(
              item,
              item.qty,
              isWholesaleMode,
            );
            return (
              <div
                key={item.productId}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-12 w-12 shrink-0 rounded-xl border border-line object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted">
                      <Gem className="h-5 w-5" aria-hidden="true" />
                    </span>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="line-clamp-2 sm:truncate text-xs font-bold text-ink">
                      {item.name}
                    </div>
                    <div className="text-xs text-muted">
                      {formatMoney(unitPriceCents)} c/u
                      {isWholesaleApplied ? (
                        <span className="ml-1 text-ok font-semibold">(Mayorista)</span>
                      ) : null}{' '}
                      ·{' '}
                      <strong className="text-ink">{formatMoney(unitPriceCents * item.qty)}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setItemQty(item.productId, item.qty - 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink cursor-pointer"
                    aria-label="Restar unidad"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[2rem] text-center text-xs font-bold">{item.qty}</span>
                  <button
                    type="button"
                    disabled={item.qty >= item.maxStockQty}
                    onClick={() => setItemQty(item.productId, item.qty + 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink disabled:opacity-40 cursor-pointer"
                    aria-label="Sumar unidad"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:text-danger cursor-pointer"
                    aria-label="Quitar del pedido"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="p-4 space-y-1">
            {isWholesaleMode && wholesaleSummary.savingsCents > 0 ? (
              <div className="flex items-center justify-between text-xs text-ok font-semibold">
                <span>Ahorro mayorista</span>
                <span>-{formatMoney(wholesaleSummary.savingsCents)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-sm font-bold">
              <span>{isWholesaleMode ? 'Total mayorista' : 'Total estimado'}</span>
              <span>{formatMoney(effectiveTotalCents)}</span>
            </div>
          </div>
        </section>

        {/* Customer info & seller WhatsApp form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-3 rounded-2xl border border-line bg-card p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-sm font-bold">Tus datos para confirmar rápido</h2>
              <p className="text-xs text-muted">
                Se envía directo al WhatsApp de{' '}
                <strong className="text-ink">{effectiveSeller?.fullName ?? 'tu vendedor'}</strong>.
              </p>
            </div>

            {publicMeta.sellers.length > 1 ? (
              <select
                aria-label="Vendedor que atiende"
                value={effectiveSeller?.sellerSlug ?? ''}
                onChange={(e) => setSelectedSellerSlug(e.target.value)}
                className="w-full sm:w-auto rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium outline-none focus:border-brand"
              >
                {publicMeta.sellers.map((seller) => (
                  <option key={seller.id} value={seller.sellerSlug}>
                    Atiende: {seller.fullName}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="cust-name" className="block text-xs font-semibold">
                {isWholesaleMode ? 'Nombre o comercio *' : 'Tu nombre *'}
              </label>
              <input
                id="cust-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={isWholesaleMode ? 'Ej. Tienda Sol / Lucía' : 'Ej. Lucía Gómez'}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cust-phone" className="block text-xs font-semibold">
                Tu teléfono / WhatsApp *
              </label>
              <input
                id="cust-phone"
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Ej. 381 555-4444"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Delivery method selector buttons */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold">Modalidad de entrega *</span>
            <div
              className="grid gap-2.5 sm:grid-cols-2"
              role="group"
              aria-label="Modalidad de entrega"
            >
              {deliveryOptions.map((option) => {
                const isSelected = selectedDeliveryTitle === option.title;
                const isUber = isUberMotoMethod(option.title);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectDelivery(option.title)}
                    className={`flex min-h-[54px] items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-brand bg-brand/5 ring-1 ring-brand'
                        : 'border-line bg-surface hover:border-muted'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        isSelected
                          ? 'bg-brand text-brand-ink'
                          : 'bg-card text-muted border border-line'
                      }`}
                    >
                      {isUber ? (
                        <Bike className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-ink">{option.title}</div>
                      {option.description ? (
                        <p className="text-[11px] leading-snug text-muted">{option.description}</p>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {isUberSelected ? (
              <div
                role="status"
                className="rounded-xl border border-accent/35 bg-accent-soft/60 p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                    <AlertCircle className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    Condiciones de envío por Uber Moto
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUberMotoNotice(true)}
                    className="shrink-0 font-semibold text-accent underline cursor-pointer"
                  >
                    Ver aviso
                  </button>
                </div>
                <p className="leading-relaxed text-ink">
                  • <strong>Pedido:</strong> Se abona por{' '}
                  <strong>transferencia bancaria el total</strong> o{' '}
                  <strong>abonando la mitad del total</strong> ({formatMoney(depositHalfCents)})
                  para confirmar tu compra.
                </p>
                <p className="leading-relaxed text-ink">
                  • <strong>Envío:</strong> Se paga <strong>en efectivo al Uber Moto</strong> cuando
                  llegue a tu domicilio.
                </p>
              </div>
            ) : null}
          </div>

          {/* Payment method selector buttons */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold">Método de pago *</span>
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              role="group"
              aria-label="Método de pago"
            >
              {CHECKOUT_PAYMENT_METHODS.map((method) => {
                const isDisabled = isUberSelected && method === CASH_PAYMENT_METHOD;
                const isSelected = effectivePaymentMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    disabled={isDisabled}
                    aria-pressed={isSelected}
                    onClick={() => setPaymentMethod(method)}
                    className={`flex min-h-[48px] flex-col justify-center rounded-xl border px-3.5 py-2.5 text-left transition ${
                      isDisabled
                        ? 'border-line bg-surface/60 text-muted opacity-50 cursor-not-allowed'
                        : isSelected
                          ? 'border-brand bg-brand/5 ring-1 ring-brand cursor-pointer'
                          : 'border-line bg-surface hover:border-muted cursor-pointer'
                    }`}
                  >
                    <span className="text-xs font-bold text-ink">{method}</span>
                    {isUberSelected && method === TRANSFER_PAYMENT_METHOD ? (
                      <span className="text-[11px] text-muted">
                        Total o 50% ({formatMoney(depositHalfCents)}) para confirmar
                      </span>
                    ) : isDisabled ? (
                      <span className="text-[11px] text-muted">
                        Solo para Retiro en Lomas de Tafí
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="cust-address" className="block text-xs font-semibold">
              {isUberSelected
                ? 'Dirección exacta para Uber Moto *'
                : 'Zona o referencia (opcional)'}
            </label>
            <input
              id="cust-address"
              type="text"
              required={isUberSelected}
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder={
                isUberSelected
                  ? 'Ej. Calle, altura y referencias en Lomas / SMT / Yerba Buena'
                  : 'Ej. Lomas de Tafí / horario preferido'
              }
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="cust-notes" className="block text-xs font-semibold">
              Notas o aclaraciones (opcional)
            </label>
            <textarea
              id="cust-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Horario preferido, consulta o detalle"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || (isWholesaleMode && !wholesaleSummary.meetsMinOrder)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-brand-ink transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {isSubmitting
              ? 'Registrando pedido...'
              : `Enviar ${isWholesaleMode ? 'pedido mayorista ' : ''}a ${effectiveSeller?.fullName ?? 'WhatsApp'}`}
          </button>
        </form>
      </div>

      {/* Auto popup modal when Uber Moto is selected */}
      {showUberMotoNotice ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/45 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="uber-moto-modal-title"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-line bg-card p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Bike className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h2 id="uber-moto-modal-title" className="text-base font-bold text-ink">
                  Importante sobre envíos por Uber Moto
                </h2>
                <p className="text-xs text-muted">
                  Tené en cuenta cómo se realiza el pago antes de confirmar tu compra:
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
                <div className="font-bold text-ink">
                  1. Pago del pedido (Transferencia bancaria)
                </div>
                <p className="leading-relaxed text-muted">
                  El pedido se abona por{' '}
                  <strong className="text-ink">transferencia bancaria</strong> pagando el{' '}
                  <strong className="text-ink">total</strong> o{' '}
                  <strong className="text-ink">abonando la mitad del total</strong> para confirmar
                  tu compra.
                </p>
                {effectiveTotalCents > 0 ? (
                  <p className="pt-0.5 font-semibold text-ink">
                    Total: {formatMoney(effectiveTotalCents)} · Mitad (50%):{' '}
                    {formatMoney(depositHalfCents)}
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
                <div className="font-bold text-ink">2. Pago del envío (Efectivo al llegar)</div>
                <p className="leading-relaxed text-muted">
                  El pago del envío se realiza{' '}
                  <strong className="text-ink">en efectivo al Uber Moto</strong> cuando llegue a tu
                  domicilio.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowUberMotoNotice(false)}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-brand-ink hover:opacity-90 cursor-pointer"
            >
              Entendido, continuar con mi pedido
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
