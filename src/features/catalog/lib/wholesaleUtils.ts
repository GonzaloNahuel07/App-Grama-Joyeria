import { formatMoney } from '../../../shared/lib/money';
import type { CartItem } from '../../../shared/types/domain';

/**
 * Resolves the unit price in cents for a line item depending on retail vs wholesale mode and min qty.
 */
export function resolveEffectiveUnitPrice(
  item: {
    retailPriceCents: number;
    wholesalePriceCents?: number | null;
    wholesaleMinQty?: number | null;
  },
  qty: number,
  isWholesaleMode: boolean,
): { unitPriceCents: number; isWholesaleApplied: boolean } {
  if (
    isWholesaleMode &&
    item.wholesalePriceCents !== null &&
    item.wholesalePriceCents !== undefined &&
    qty >= (item.wholesaleMinQty ?? 1)
  ) {
    return {
      unitPriceCents: item.wholesalePriceCents,
      isWholesaleApplied: true,
    };
  }

  return {
    unitPriceCents: item.retailPriceCents,
    isWholesaleApplied: false,
  };
}

/**
 * Computes retail equivalent, wholesale total, customer savings, and minimum order status.
 */
export function calculateWholesaleCartSummary(
  items: CartItem[],
  minOrderCents: number,
): {
  retailTotalCents: number;
  wholesaleTotalCents: number;
  savingsCents: number;
  meetsMinOrder: boolean;
  missingForMinCents: number;
} {
  let retailTotalCents = 0;
  let wholesaleTotalCents = 0;

  for (const item of items) {
    retailTotalCents += item.retailPriceCents * item.qty;
    const { unitPriceCents } = resolveEffectiveUnitPrice(item, item.qty, true);
    wholesaleTotalCents += unitPriceCents * item.qty;
  }

  const savingsCents = Math.max(0, retailTotalCents - wholesaleTotalCents);
  const meetsMinOrder = wholesaleTotalCents >= minOrderCents;
  const missingForMinCents = Math.max(0, minOrderCents - wholesaleTotalCents);

  return {
    retailTotalCents,
    wholesaleTotalCents,
    savingsCents,
    meetsMinOrder,
    missingForMinCents,
  };
}

/**
 * Builds a shareable wholesale catalog URL with seller attribution and optional access code.
 */
export function buildShareableWholesaleUrl(
  origin: string,
  sellerSlug: string,
  accessCode?: string,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const params = new URLSearchParams({ v: sellerSlug.trim().toLowerCase() || 'nahuel' });
  if (accessCode && accessCode.trim().length > 0) {
    params.set('codigo', accessCode.trim());
  }
  return `${cleanOrigin}/mayorista?${params.toString()}`;
}

/**
 * Formats a WhatsApp wholesale order message clearly marked for partner prioritization.
 */
export function formatWholesaleWhatsAppMessage(options: {
  businessName: string;
  sellerName: string;
  orderCode: string;
  items: CartItem[];
  totalCents: number;
  customerName: string;
  customerPhone: string;
  deliveryMethod: string;
  deliveryAddress: string;
  paymentMethod: string;
  notes: string;
}): string {
  const itemLines = options.items
    .map((item) => {
      const { unitPriceCents, isWholesaleApplied } = resolveEffectiveUnitPrice(
        item,
        item.qty,
        true,
      );
      const tag = isWholesaleApplied ? ' [Mayorista]' : '';
      return `• ${item.qty}x ${item.name}${tag} (${formatMoney(unitPriceCents * item.qty)})`;
    })
    .join('\n');

  const lines = [
    `Hola ${options.sellerName}! Te envío un *PEDIDO MAYORISTA* de *${options.businessName}*`,
    `Código: *${options.orderCode}*`,
    '',
    '*Detalle:*',
    itemLines,
    '',
    `*Total mayorista:* ${formatMoney(options.totalCents)}`,
    '',
    '*Datos del cliente / comercio:*',
    `• Nombre: ${options.customerName.trim()}`,
    `• Teléfono: ${options.customerPhone.trim()}`,
    `• Entrega: ${options.deliveryMethod.trim()}`,
  ];

  if (options.deliveryAddress.trim()) {
    lines.push(`• Zona / Dirección: ${options.deliveryAddress.trim()}`);
  }
  lines.push(`• Pago: ${options.paymentMethod.trim()}`);
  if (options.notes.trim()) {
    lines.push(`• Notas: ${options.notes.trim()}`);
  }

  return lines.join('\n');
}
