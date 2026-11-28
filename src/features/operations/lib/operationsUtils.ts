import type { Expense, ExpenseCategory, Order, OrderStatus } from '../../../shared/types/domain';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  inventory: 'Compra de mercadería / Reinversión',
  packaging: 'Packaging y presentación',
  shipping: 'Envíos y cadetería',
  marketing: 'Publicidad / Redes',
  other: 'Otros gastos',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
};

/**
 * Computes gross profit in cents for a single order based on snapshot unit prices and costs.
 */
export function calculateOrderProfitCents(order: Order): number {
  return order.items.reduce(
    (sum, item) => sum + (item.unitPriceCents - item.unitCostCents) * item.qty,
    0,
  );
}

/**
 * Summarizes realized revenue, cost of goods sold, expenses/reinvestments, and net cashflow.
 */
export function summarizeCashflow(
  orders: Order[],
  expenses: Expense[],
): {
  pendingCount: number;
  confirmedCount: number;
  revenueCents: number;
  cogsCents: number;
  grossProfitCents: number;
  expensesCents: number;
  netCashflowCents: number;
  expensesByCategory: Record<ExpenseCategory, number>;
} {
  let pendingCount = 0;
  let confirmedCount = 0;
  let revenueCents = 0;
  let cogsCents = 0;

  for (const order of orders) {
    if (order.status === 'pending') {
      pendingCount += 1;
      continue;
    }
    if (order.status === 'confirmed' || order.status === 'delivered') {
      confirmedCount += 1;
      revenueCents += order.totalCents;
      for (const item of order.items) {
        cogsCents += item.unitCostCents * item.qty;
      }
    }
  }

  const expensesByCategory: Record<ExpenseCategory, number> = {
    inventory: 0,
    packaging: 0,
    shipping: 0,
    marketing: 0,
    other: 0,
  };

  let expensesCents = 0;
  for (const expense of expenses) {
    expensesCents += expense.amountCents;
    expensesByCategory[expense.category] += expense.amountCents;
  }

  return {
    pendingCount,
    confirmedCount,
    revenueCents,
    cogsCents,
    grossProfitCents: revenueCents - cogsCents,
    expensesCents,
    netCashflowCents: revenueCents - expensesCents,
    expensesByCategory,
  };
}

/**
 * Filters orders by status, assigned seller slug, and free-text query.
 */
export function filterOrders(
  orders: Order[],
  filters: { status: OrderStatus | 'all'; sellerSlug: string; query: string },
): Order[] {
  const query = filters.query.trim().toLowerCase();

  return orders.filter((order) => {
    if (filters.status !== 'all' && order.status !== filters.status) return false;
    if (filters.sellerSlug !== 'all' && order.sellerSlug !== filters.sellerSlug) return false;
    if (!query) return true;

    const haystack = [
      order.orderCode,
      order.customerName,
      order.customerPhone,
      order.notes,
      ...order.items.map((item) => item.productNameSnapshot),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

/**
 * Filters expenses by category and description/author text query.
 */
export function filterExpenses(
  expenses: Expense[],
  filters: { category: ExpenseCategory | 'all'; query: string },
): Expense[] {
  const query = filters.query.trim().toLowerCase();

  return expenses.filter((expense) => {
    if (filters.category !== 'all' && expense.category !== filters.category) return false;
    if (!query) return true;
    const text = [
      expense.description,
      expense.createdByName,
      EXPENSE_CATEGORY_LABELS[expense.category],
    ]
      .join(' ')
      .toLowerCase();
    return text.includes(query);
  });
}
