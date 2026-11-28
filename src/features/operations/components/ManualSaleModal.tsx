import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { storeService } from '../../../services';
import { formatMoney, fromCents, toCents } from '../../../shared/lib/money';
import type { PartnerProfile, Product } from '../../../shared/types/domain';
import { manualSaleSchema } from '../lib/operationsSchema';

interface SaleLineDraft {
  productId: string;
  name: string;
  maxStockQty: number;
  qty: number;
  unitPriceInput: string;
  unitCostCents: number;
}

interface ManualSaleModalProps {
  products: Product[];
  partners: PartnerProfile[];
  defaultSellerSlug: string;
  deliveryOptions: string[];
  onClose: () => void;
  onCreated: (orderCode: string) => void;
}

const PAYMENT_OPTIONS = ['Transferencia', 'Efectivo', 'Mercado Pago / Tarjeta', 'Otro'] as const;

/**
 * Modal for recording direct/offline sales (Instagram DM, in-person, or direct WhatsApp) with automatic stock deduction.
 */
export function ManualSaleModal({
  products,
  partners,
  defaultSellerSlug,
  deliveryOptions,
  onClose,
  onCreated,
}: ManualSaleModalProps) {
  const availableProducts = products.filter((p) => p.stockQty > 0);

  const [selectedProductId, setSelectedProductId] = useState(availableProducts[0]?.id ?? '');
  const [lines, setLines] = useState<SaleLineDraft[]>([]);
  const [sellerSlug, setSellerSlug] = useState(defaultSellerSlug);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState(deliveryOptions[0] ?? 'Presencial');
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_OPTIONS[0]);
  const [notes, setNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleAddLine() {
    setErrorMessage(null);
    const product = availableProducts.find((p) => p.id === selectedProductId);
    if (!product) return;

    const existing = lines.find((line) => line.productId === product.id);
    if (existing) {
      if (existing.qty >= existing.maxStockQty) {
        setErrorMessage(
          `Ya agregaste el máximo en stock (${existing.maxStockQty} u.) de ${product.name}.`,
        );
        return;
      }
      setLines((prev) =>
        prev.map((line) => (line.productId === product.id ? { ...line, qty: line.qty + 1 } : line)),
      );
      return;
    }

    setLines((prev) => [
      ...prev,
      {
        productId: product.id,
        name: product.name,
        maxStockQty: product.stockQty,
        qty: 1,
        unitPriceInput: String(fromCents(product.retailPriceCents)),
        unitCostCents: product.costCents,
      },
    ]);
  }

  function updateLineQty(productId: string, nextQty: number) {
    if (nextQty <= 0) {
      setLines((prev) => prev.filter((l) => l.productId !== productId));
      return;
    }
    setLines((prev) =>
      prev.map((line) =>
        line.productId === productId ? { ...line, qty: Math.min(nextQty, line.maxStockQty) } : line,
      ),
    );
  }

  function updateLinePrice(productId: string, value: string) {
    setLines((prev) =>
      prev.map((line) =>
        line.productId === productId ? { ...line, unitPriceInput: value } : line,
      ),
    );
  }

  const totalCents = lines.reduce((sum, line) => {
    const val = Number(line.unitPriceInput || '0');
    const unitCents = Number.isFinite(val) && val >= 0 ? toCents(val) : 0;
    return sum + unitCents * line.qty;
  }, 0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    if (lines.length === 0) {
      setErrorMessage('Agregá al menos un accesorio con stock antes de guardar la venta.');
      return;
    }

    const parsed = manualSaleSchema.safeParse({
      sellerSlug,
      customerName,
      customerPhone,
      deliveryMethod,
      paymentMethod,
      notes,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Revisá los datos de la venta.');
      return;
    }

    const preparedItems: Array<{ productId: string; qty: number; unitPriceCents: number }> = [];
    for (const line of lines) {
      const amount = Number(line.unitPriceInput);
      if (!Number.isFinite(amount) || amount < 0) {
        setErrorMessage(`Ingresá un precio válido para "${line.name}".`);
        return;
      }
      preparedItems.push({
        productId: line.productId,
        qty: line.qty,
        unitPriceCents: toCents(amount),
      });
    }

    setIsSubmitting(true);
    try {
      const v = parsed.data;
      const created = await storeService.createManualSale({
        ...v,
        items: preparedItems,
      });
      onCreated(created.orderCode);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No pudimos registrar la venta.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-sale-title"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-line bg-card p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2 id="manual-sale-title" className="text-base font-bold">
              Registrar venta directa
            </h2>
            <p className="text-xs text-muted">
              Para ventas por Instagram, feria o presencial; descuenta el stock automáticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line p-1.5 text-muted hover:text-ink cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Product picker */}
          <div className="rounded-xl border border-line bg-surface p-3 space-y-2.5">
            <label htmlFor="sale-product-select" className="block text-xs font-semibold">
              Sumar accesorios del inventario
            </label>
            {availableProducts.length === 0 ? (
              <p className="text-xs text-muted">
                No hay accesorios con stock mayor a 0 en este momento.
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  id="sale-product-select"
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="flex-1 rounded-xl border border-line bg-card px-3 py-2 text-xs outline-none focus:border-brand"
                >
                  {availableProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stockQty} disp. · {formatMoney(p.retailPriceCents)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-brand-ink cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Agregar
                </button>
              </div>
            )}

            {lines.length > 0 ? (
              <div className="divide-y divide-line rounded-xl border border-line bg-card">
                {lines.map((line) => (
                  <div
                    key={line.productId}
                    className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate">{line.name}</div>
                      <div className="text-muted">Stock disp: {line.maxStockQty}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-muted">
                        Precio $:
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPriceInput}
                          onChange={(e) => updateLinePrice(line.productId, e.target.value)}
                          className="ml-1 w-24 rounded-lg border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink"
                        />
                      </label>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateLineQty(line.productId, line.qty - 1)}
                          className="rounded border border-line bg-surface p-1 cursor-pointer"
                          aria-label="Restar"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <span className="min-w-[1.4rem] text-center font-bold">{line.qty}</span>
                        <button
                          type="button"
                          disabled={line.qty >= line.maxStockQty}
                          onClick={() => updateLineQty(line.productId, line.qty + 1)}
                          className="rounded border border-line bg-surface p-1 disabled:opacity-40 cursor-pointer"
                          aria-label="Sumar"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => updateLineQty(line.productId, 0)}
                        className="p-1 text-muted hover:text-danger cursor-pointer"
                        aria-label="Quitar línea"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="p-2.5 flex items-center justify-between text-xs font-bold">
                  <span>Total de la venta</span>
                  <span>{formatMoney(totalCents)}</span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="sale-customer" className="block text-xs font-semibold">
                Cliente o canal *
              </label>
              <input
                id="sale-customer"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ej. Martina (Instagram DM)"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="sale-seller" className="block text-xs font-semibold">
                Quién vendió *
              </label>
              <select
                id="sale-seller"
                value={sellerSlug}
                onChange={(e) => setSellerSlug(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              >
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.sellerSlug}>
                    {partner.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="sale-delivery" className="block text-xs font-semibold">
                Entrega
              </label>
              <select
                id="sale-delivery"
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              >
                <option value="Presencial">Presencial</option>
                {deliveryOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="sale-payment" className="block text-xs font-semibold">
                Medio de pago
              </label>
              <select
                id="sale-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              >
                {PAYMENT_OPTIONS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="sale-phone" className="block text-xs font-semibold">
                Teléfono (opcional)
              </label>
              <input
                id="sale-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="11 5555-0000"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="sale-notes" className="block text-xs font-semibold">
                Notas internas (opcional)
              </label>
              <input
                id="sale-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Descuento, seña o detalle"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-brand px-5 py-2 text-xs font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Registrando...' : 'Guardar venta y descontar stock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
