import { describe, expect, it } from 'vitest';
import type { Expense, Order } from '../../../shared/types/domain';
import {
  calculateOrderProfitCents,
  filterExpenses,
  filterOrders,
  summarizeCashflow,
} from './operationsUtils';

const SAMPLE_ORDERS: Order[] = [
  {
    id: 'o-1',
    orderCode: 'PED-1001',
    source: 'catalog',
    sellerSlug: 'nahuel',
    assignedProfileId: 'p-1',
    customerName: 'Camila R.',
    customerPhone: '1155551111',
    deliveryMethod: 'Retiro',
    deliveryAddress: '',
    paymentMethod: 'Transferencia',
    notes: '',
    status: 'pending',
    totalCents: 1850000,
    items: [
      {
        id: 'oi-1',
        productId: 'prod-1',
        productNameSnapshot: 'Anillo Regulable Acero Blanco',
        qty: 1,
        unitPriceCents: 1850000,
        unitCostCents: 920000,
      },
    ],
    createdBy: null,
    confirmedBy: null,
    confirmedAt: null,
    createdAt: '2026-11-28T10:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
  },
  {
    id: 'o-2',
    orderCode: 'VTA-2002',
    source: 'manual',
    sellerSlug: 'hermana',
    assignedProfileId: 'p-2',
    customerName: 'Sofía M.',
    customerPhone: '',
    deliveryMethod: 'Presencial',
    deliveryAddress: '',
    paymentMethod: 'Efectivo',
    notes: '',
    status: 'confirmed',
    totalCents: 2450000,
    items: [
      {
        id: 'oi-2',
        productId: 'prod-2',
        productNameSnapshot: 'Cadena Eslabones Acero',
        qty: 1,
        unitPriceCents: 2450000,
        unitCostCents: 1180000,
      },
    ],
    createdBy: 'p-2',
    confirmedBy: 'p-2',
    confirmedAt: '2026-11-28T12:00:00Z',
    createdAt: '2026-11-28T12:00:00Z',
    updatedAt: '2026-11-28T12:00:00Z',
  },
];

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'e-1',
    category: 'inventory',
    description: 'Reposición lote acero quirúrgico',
    amountCents: 1500000,
    expenseDate: '2026-11-27',
    createdBy: 'p-1',
    createdByName: 'Nahuel',
    createdAt: '2026-11-27T14:00:00Z',
  },
  {
    id: 'e-2',
    category: 'packaging',
    description: 'Bolsitas y tarjetas',
    amountCents: 350000,
    expenseDate: '2026-11-28',
    createdBy: 'p-2',
    createdByName: 'Hermana',
    createdAt: '2026-11-28T09:00:00Z',
  },
];

describe('operationsUtils', () => {
  it('computes order profit and cashflow excluding pending or cancelled orders from revenue', () => {
    expect(calculateOrderProfitCents(SAMPLE_ORDERS[1]!)).toBe(1270000);

    const summary = summarizeCashflow(SAMPLE_ORDERS, SAMPLE_EXPENSES);
    expect(summary).toEqual({
      pendingCount: 1,
      confirmedCount: 1,
      revenueCents: 2450000,
      cogsCents: 1180000,
      grossProfitCents: 1270000,
      expensesCents: 1850000,
      netCashflowCents: 600000,
      expensesByCategory: {
        inventory: 1500000,
        packaging: 350000,
        shipping: 0,
        marketing: 0,
        other: 0,
      },
    });
  });

  it('filters orders and expenses cleanly', () => {
    expect(
      filterOrders(SAMPLE_ORDERS, { status: 'pending', sellerSlug: 'nahuel', query: 'camila' }).map(
        (o) => o.id,
      ),
    ).toEqual(['o-1']);

    expect(
      filterExpenses(SAMPLE_EXPENSES, { category: 'packaging', query: 'hermana' }).map((e) => e.id),
    ).toEqual(['e-2']);
  });
});
