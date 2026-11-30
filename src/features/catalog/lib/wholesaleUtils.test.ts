import { describe, expect, it } from 'vitest';
import type { CartItem } from '../../../shared/types/domain';
import {
  buildShareableWholesaleUrl,
  calculateWholesaleCartSummary,
  formatWholesaleWhatsAppMessage,
  resolveEffectiveUnitPrice,
} from './wholesaleUtils';

const WHOLESALE_ITEM: CartItem = {
  productId: 'p-1',
  name: 'Anillo Regulable Acero Blanco',
  retailPriceCents: 1850000,
  wholesalePriceCents: 1450000,
  wholesaleMinQty: 3,
  maxStockQty: 10,
  imageUrl: null,
  qty: 3,
};

describe('wholesaleUtils', () => {
  it('applies wholesale price only when mode is active and min qty is met', () => {
    expect(resolveEffectiveUnitPrice(WHOLESALE_ITEM, 2, true)).toEqual({
      unitPriceCents: 1850000,
      isWholesaleApplied: false,
    });
    expect(resolveEffectiveUnitPrice(WHOLESALE_ITEM, 3, true)).toEqual({
      unitPriceCents: 1450000,
      isWholesaleApplied: true,
    });
    expect(resolveEffectiveUnitPrice(WHOLESALE_ITEM, 3, false)).toEqual({
      unitPriceCents: 1850000,
      isWholesaleApplied: false,
    });
  });

  it('calculates savings and minimum wholesale order progress', () => {
    const summaryBelow = calculateWholesaleCartSummary([WHOLESALE_ITEM], 5000000);
    expect(summaryBelow).toEqual({
      retailTotalCents: 5550000,
      wholesaleTotalCents: 4350000,
      savingsCents: 1200000,
      meetsMinOrder: false,
      missingForMinCents: 650000,
    });

    const summaryOk = calculateWholesaleCartSummary([WHOLESALE_ITEM], 4000000);
    expect(summaryOk.meetsMinOrder).toBe(true);
    expect(summaryOk.missingForMinCents).toBe(0);
  });

  it('builds shareable wholesale URLs and WhatsApp messages', () => {
    expect(buildShareableWholesaleUrl('https://grama.app/', 'lourdes', 'GRAMA-MAYOR')).toBe(
      'https://grama.app/mayorista?v=lourdes&codigo=GRAMA-MAYOR',
    );

    const msg = formatWholesaleWhatsAppMessage({
      businessName: 'Grama Joyería',
      sellerName: 'Lourdes',
      orderCode: 'MAY-001',
      items: [WHOLESALE_ITEM],
      totalCents: 4350000,
      customerName: 'Tienda Sol',
      customerPhone: '3815550000',
      deliveryMethod: 'Correo',
      deliveryAddress: 'Tucumán',
      paymentMethod: 'Transferencia',
      notes: '',
    });

    expect(msg).toContain('PEDIDO MAYORISTA');
    expect(msg).toContain('3x Anillo Regulable Acero Blanco [Mayorista]');
  });
});
