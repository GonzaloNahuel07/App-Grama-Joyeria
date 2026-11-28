import { describe, expect, it } from 'vitest';
import type {
  Category,
  Expense,
  Order,
  PartnerProfile,
  Product,
} from '../../../shared/types/domain';
import {
  buildCashflowCsv,
  buildDashboardAnalytics,
  isDayInRange,
  resolveDateRange,
} from './analyticsUtils';

const PARTNERS: PartnerProfile[] = [
  {
    id: 'p-1',
    fullName: 'Nahuel',
    sellerSlug: 'nahuel',
    whatsappNumber: '5493815104284',
    role: 'owner',
    isActive: true,
  },
  {
    id: 'p-2',
    fullName: 'Lourdes',
    sellerSlug: 'lourdes',
    whatsappNumber: '5493815125590',
    role: 'partner',
    isActive: true,
  },
];

const CATEGORIES: Category[] = [
  { id: 'cat-anillos', name: 'Anillos', slug: 'anillos', sortOrder: 1, isActive: true },
  { id: 'cat-aros', name: 'Aros', slug: 'aros', sortOrder: 2, isActive: true },
];

const PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    sku: 'AN-1',
    name: 'Anillo Acero Blanco',
    slug: 'anillo-acero-blanco',
    description: '',
    materialDetails: '',
    categoryId: 'cat-anillos',
    costCents: 500000,
    retailPriceCents: 1200000,
    wholesalePriceCents: null,
    wholesaleMinQty: null,
    stockQty: 4,
    minStockQty: 2,
    isActive: true,
    images: [],
    createdBy: null,
    updatedBy: null,
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
  },
];

const ORDERS: Order[] = [
  {
    id: 'o-1',
    orderCode: 'PED-1',
    source: 'catalog',
    sellerSlug: 'lourdes',
    assignedProfileId: 'p-2',
    customerName: 'Ana',
    customerPhone: '',
    deliveryMethod: 'Retiro',
    deliveryAddress: '',
    paymentMethod: 'Transferencia',
    notes: '',
    status: 'confirmed',
    totalCents: 2400000,
    items: [
      {
        id: 'i-1',
        productId: 'prod-1',
        productNameSnapshot: 'Anillo Acero Blanco',
        qty: 2,
        unitPriceCents: 1200000,
        unitCostCents: 500000,
      },
    ],
    createdBy: null,
    confirmedBy: 'p-2',
    confirmedAt: '2026-11-27T15:00:00Z',
    createdAt: '2026-11-27T14:00:00Z',
    updatedAt: '2026-11-27T15:00:00Z',
  },
  {
    id: 'o-2',
    orderCode: 'PED-2',
    source: 'catalog',
    sellerSlug: 'nahuel',
    assignedProfileId: 'p-1',
    customerName: 'Luis',
    customerPhone: '',
    deliveryMethod: 'Moto',
    deliveryAddress: '',
    paymentMethod: 'Efectivo',
    notes: '',
    status: 'pending',
    totalCents: 1200000,
    items: [],
    createdBy: null,
    confirmedBy: null,
    confirmedAt: null,
    createdAt: '2026-11-28T10:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
  },
];

const EXPENSES: Expense[] = [
  {
    id: 'e-1',
    category: 'inventory',
    description: 'Compra proveedor',
    amountCents: 1000000,
    expenseDate: '2026-11-27',
    createdBy: 'p-1',
    createdByName: 'Nahuel',
    createdAt: '2026-11-27T10:00:00Z',
  },
];

describe('analyticsUtils', () => {
  it('resolves inclusive date ranges and checks boundaries', () => {
    const refNow = new Date(2026, 10, 28, 12, 0, 0); // 2026-11-28
    const sevenDays = resolveDateRange('7d', '', '', refNow);
    expect(sevenDays).toEqual({ startDay: '2026-11-22', endDay: '2026-11-28' });
    expect(isDayInRange('2026-11-22', sevenDays)).toBe(true);
    expect(isDayInRange('2026-11-21', sevenDays)).toBe(false);
  });

  it('aggregates revenue, profit, slices, top products, and CSV export', () => {
    const analytics = buildDashboardAnalytics({
      orders: ORDERS,
      expenses: EXPENSES,
      products: PRODUCTS,
      categories: CATEGORIES,
      partners: PARTNERS,
      range: { startDay: '2026-11-22', endDay: '2026-11-28' },
    });

    expect(analytics.revenueCents).toBe(2400000);
    expect(analytics.cogsCents).toBe(1000000);
    expect(analytics.grossProfitCents).toBe(1400000);
    expect(analytics.grossMarginPercent).toBe(58);
    expect(analytics.expensesCents).toBe(1000000);
    expect(analytics.netCashflowCents).toBe(1400000);
    expect(analytics.pendingOrdersCount).toBe(1);
    expect(analytics.sellerSlices[0]?.label).toBe('Lourdes');
    expect(analytics.topProducts[0]?.unitsSold).toBe(2);
    expect(analytics.categoryPerformance[0]?.name).toBe('Anillos');

    const csv = buildCashflowCsv(analytics);
    expect(csv).toContain('PED-1');
    expect(csv).toContain('Compra proveedor');
  });
});
