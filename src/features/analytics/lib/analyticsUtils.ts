import { EXPENSE_CATEGORY_LABELS } from '../../operations/lib/operationsUtils';
import type {
  Category,
  Expense,
  ExpenseCategory,
  Order,
  PartnerProfile,
  Product,
} from '../../../shared/types/domain';
import { fromCents } from '../../../shared/lib/money';

export type AnalyticsPeriod = '7d' | 'month' | '30d' | 'all' | 'custom';

export interface DateRange {
  startDay: string | null;
  endDay: string | null;
}

export interface ChartSlice {
  key: string;
  label: string;
  amountCents: number;
  percent: number;
  count?: number;
  color: string;
}

export interface TimelineBucket {
  key: string;
  label: string;
  revenueCents: number;
  expensesCents: number;
}

export interface ProductPerformanceRow {
  key: string;
  name: string;
  unitsSold: number;
  revenueCents: number;
  profitCents: number;
  currentStockQty: number | null;
  minStockQty: number | null;
}

export interface CategoryPerformanceRow {
  key: string;
  name: string;
  unitsSold: number;
  revenueCents: number;
  sharePercent: number;
}

export interface DashboardAnalytics {
  revenueCents: number;
  cogsCents: number;
  grossProfitCents: number;
  grossMarginPercent: number;
  expensesCents: number;
  netCashflowCents: number;
  confirmedOrdersCount: number;
  averageTicketCents: number;
  pendingOrdersCount: number;
  inventoryCostCapitalCents: number;
  inventoryRetailPotentialCents: number;
  expenseSlices: ChartSlice[];
  sellerSlices: ChartSlice[];
  catalogSalesCents: number;
  manualSalesCents: number;
  timelineBuckets: TimelineBucket[];
  topProducts: ProductPerformanceRow[];
  categoryPerformance: CategoryPerformanceRow[];
  periodOrders: Order[];
  periodExpenses: Expense[];
}

const CHART_PALETTE = ['#1f2937', '#b45309', '#15803d', '#0369a1', '#7c3aed', '#be123c'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats a Date or ISO timestamp into a local YYYY-MM-DD day key without timezone drift.
 */
export function toLocalDayKey(input: string | Date): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return input;
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return '1970-01-01';
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function addDays(base: Date, deltaDays: number): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  copy.setDate(copy.getDate() + deltaDays);
  return copy;
}

/**
 * Resolves inclusive YYYY-MM-DD bounds for the chosen period preset or custom date inputs.
 */
export function resolveDateRange(
  period: AnalyticsPeriod,
  customStart = '',
  customEnd = '',
  now = new Date(),
): DateRange {
  const todayKey = toLocalDayKey(now);

  if (period === 'all') {
    return { startDay: null, endDay: null };
  }
  if (period === '7d') {
    return { startDay: toLocalDayKey(addDays(now, -6)), endDay: todayKey };
  }
  if (period === '30d') {
    return { startDay: toLocalDayKey(addDays(now, -29)), endDay: todayKey };
  }
  if (period === 'month') {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDay: toLocalDayKey(monthStart), endDay: todayKey };
  }

  return {
    startDay: /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : null,
    endDay: /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : null,
  };
}

/**
 * Checks whether a YYYY-MM-DD key falls inside an inclusive DateRange.
 */
export function isDayInRange(dayKey: string, range: DateRange): boolean {
  if (range.startDay && dayKey < range.startDay) return false;
  if (range.endDay && dayKey > range.endDay) return false;
  return true;
}

function toChartSlices(
  entries: Array<{ key: string; label: string; amountCents: number; count?: number }>,
): ChartSlice[] {
  const positive = entries
    .filter((entry) => entry.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents);
  const total = positive.reduce((sum, entry) => sum + entry.amountCents, 0);
  if (total <= 0) return [];

  return positive.map((entry, idx) => ({
    ...entry,
    percent: Math.round((entry.amountCents / total) * 100),
    color: CHART_PALETTE[idx % CHART_PALETTE.length] ?? '#1f2937',
  }));
}

function getWeekStartDayKey(dayKey: string): string {
  const parts = dayKey.split('-').map(Number);
  const d = new Date(parts[0] ?? 1970, (parts[1] ?? 1) - 1, parts[2] ?? 1);
  const dayOfWeek = d.getDay();
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + offsetToMonday);
  return toLocalDayKey(d);
}

function formatDayLabel(dayKey: string): string {
  const [, month, day] = dayKey.split('-');
  return `${day ?? '01'}/${month ?? '01'}`;
}

function buildTimelineBuckets(
  periodOrders: Order[],
  periodExpenses: Expense[],
  range: DateRange,
): TimelineBucket[] {
  const dayKeys: string[] = [];
  for (const order of periodOrders) {
    dayKeys.push(toLocalDayKey(order.confirmedAt ?? order.createdAt));
  }
  for (const expense of periodExpenses) {
    dayKeys.push(toLocalDayKey(expense.expenseDate));
  }

  if (dayKeys.length === 0) return [];

  dayKeys.sort();
  const minDay = range.startDay ?? dayKeys[0]!;
  const maxDay = range.endDay ?? dayKeys[dayKeys.length - 1]!;

  const minDate = new Date(`${minDay}T00:00:00`);
  const maxDate = new Date(`${maxDay}T00:00:00`);
  const diffDays = Math.max(
    1,
    Math.round((maxDate.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24)) + 1,
  );

  const granularity: 'day' | 'week' | 'month' =
    diffDays <= 14 ? 'day' : diffDays <= 75 ? 'week' : 'month';

  const bucketForDay = (dayKey: string): { key: string; label: string } => {
    if (granularity === 'day') {
      return { key: dayKey, label: formatDayLabel(dayKey) };
    }
    if (granularity === 'week') {
      const weekKey = getWeekStartDayKey(dayKey);
      return { key: weekKey, label: `Sem ${formatDayLabel(weekKey)}` };
    }
    const [year, month] = dayKey.split('-');
    return { key: `${year}-${month}`, label: `${month}/${year?.slice(-2)}` };
  };

  const buckets = new Map<string, TimelineBucket>();

  // Pre-seed consecutive days for compact short ranges so empty days remain visible
  if (granularity === 'day' && range.startDay && range.endDay && diffDays <= 14) {
    for (let i = 0; i < diffDays; i++) {
      const key = toLocalDayKey(addDays(minDate, i));
      const { label } = bucketForDay(key);
      buckets.set(key, { key, label, revenueCents: 0, expensesCents: 0 });
    }
  }

  for (const order of periodOrders) {
    const dayKey = toLocalDayKey(order.confirmedAt ?? order.createdAt);
    const b = bucketForDay(dayKey);
    const existing = buckets.get(b.key) ?? { ...b, revenueCents: 0, expensesCents: 0 };
    existing.revenueCents += order.totalCents;
    buckets.set(b.key, existing);
  }

  for (const expense of periodExpenses) {
    const dayKey = toLocalDayKey(expense.expenseDate);
    const b = bucketForDay(dayKey);
    const existing = buckets.get(b.key) ?? { ...b, revenueCents: 0, expensesCents: 0 };
    existing.expensesCents += expense.amountCents;
    buckets.set(b.key, existing);
  }

  return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Aggregates orders, expenses, and current inventory into dashboard KPIs, charts, and rankings.
 */
export function buildDashboardAnalytics(input: {
  orders: Order[];
  expenses: Expense[];
  products: Product[];
  categories: Category[];
  partners: PartnerProfile[];
  range: DateRange;
}): DashboardAnalytics {
  const productMap = new Map(input.products.map((p) => [p.id, p]));
  const categoryMap = new Map(input.categories.map((c) => [c.id, c.name]));
  const partnerMap = new Map(input.partners.map((p) => [p.sellerSlug, p.fullName]));

  let pendingOrdersCount = 0;
  const periodOrders: Order[] = [];

  for (const order of input.orders) {
    if (order.status === 'pending') {
      pendingOrdersCount += 1;
      continue;
    }
    if (order.status !== 'confirmed' && order.status !== 'delivered') {
      continue;
    }
    const dayKey = toLocalDayKey(order.confirmedAt ?? order.createdAt);
    if (isDayInRange(dayKey, input.range)) {
      periodOrders.push(order);
    }
  }

  const periodExpenses = input.expenses.filter((exp) =>
    isDayInRange(toLocalDayKey(exp.expenseDate), input.range),
  );

  let revenueCents = 0;
  let cogsCents = 0;
  let catalogSalesCents = 0;
  let manualSalesCents = 0;

  const sellerAgg = new Map<string, { label: string; amountCents: number; count: number }>();
  const productAgg = new Map<string, ProductPerformanceRow>();
  const categoryAgg = new Map<string, { name: string; unitsSold: number; revenueCents: number }>();

  for (const order of periodOrders) {
    revenueCents += order.totalCents;
    if (order.source === 'catalog') catalogSalesCents += order.totalCents;
    else manualSalesCents += order.totalCents;

    const sellerName = partnerMap.get(order.sellerSlug) ?? order.sellerSlug;
    const sellerEntry = sellerAgg.get(order.sellerSlug) ?? {
      label: sellerName,
      amountCents: 0,
      count: 0,
    };
    sellerEntry.amountCents += order.totalCents;
    sellerEntry.count += 1;
    sellerAgg.set(order.sellerSlug, sellerEntry);

    for (const item of order.items) {
      const lineRevenue = item.unitPriceCents * item.qty;
      const lineCost = item.unitCostCents * item.qty;
      cogsCents += lineCost;

      const productRef = item.productId ? productMap.get(item.productId) : undefined;
      const productKey = item.productId ?? `snap:${item.productNameSnapshot}`;
      const existingProd = productAgg.get(productKey) ?? {
        key: productKey,
        name: productRef?.name ?? item.productNameSnapshot,
        unitsSold: 0,
        revenueCents: 0,
        profitCents: 0,
        currentStockQty: productRef ? productRef.stockQty : null,
        minStockQty: productRef ? productRef.minStockQty : null,
      };
      existingProd.unitsSold += item.qty;
      existingProd.revenueCents += lineRevenue;
      existingProd.profitCents += lineRevenue - lineCost;
      productAgg.set(productKey, existingProd);

      const catKey = productRef?.categoryId ?? 'uncategorized';
      const catName = productRef?.categoryId
        ? (categoryMap.get(productRef.categoryId) ?? 'Sin categoría')
        : 'Sin categoría';
      const existingCat = categoryAgg.get(catKey) ?? {
        name: catName,
        unitsSold: 0,
        revenueCents: 0,
      };
      existingCat.unitsSold += item.qty;
      existingCat.revenueCents += lineRevenue;
      categoryAgg.set(catKey, existingCat);
    }
  }

  const expenseCategoryTotals = new Map<ExpenseCategory, number>();
  let expensesCents = 0;
  for (const exp of periodExpenses) {
    expensesCents += exp.amountCents;
    expenseCategoryTotals.set(
      exp.category,
      (expenseCategoryTotals.get(exp.category) ?? 0) + exp.amountCents,
    );
  }

  const expenseSlices = toChartSlices(
    Array.from(expenseCategoryTotals.entries()).map(([cat, amountCents]) => ({
      key: cat,
      label: EXPENSE_CATEGORY_LABELS[cat],
      amountCents,
    })),
  );

  const sellerSlices = toChartSlices(
    Array.from(sellerAgg.entries()).map(([slug, entry]) => ({
      key: slug,
      label: entry.label,
      amountCents: entry.amountCents,
      count: entry.count,
    })),
  );

  const grossProfitCents = revenueCents - cogsCents;
  const grossMarginPercent =
    revenueCents > 0 ? Math.round((grossProfitCents / revenueCents) * 100) : 0;
  const confirmedOrdersCount = periodOrders.length;
  const averageTicketCents =
    confirmedOrdersCount > 0 ? Math.round(revenueCents / confirmedOrdersCount) : 0;

  const inventoryCostCapitalCents = input.products.reduce(
    (sum, p) => sum + p.costCents * p.stockQty,
    0,
  );
  const inventoryRetailPotentialCents = input.products.reduce(
    (sum, p) => sum + p.retailPriceCents * p.stockQty,
    0,
  );

  const topProducts = Array.from(productAgg.values()).sort(
    (a, b) => b.revenueCents - a.revenueCents || b.unitsSold - a.unitsSold,
  );

  const categoryPerformance = Array.from(categoryAgg.entries())
    .map(([key, cat]) => ({
      key,
      name: cat.name,
      unitsSold: cat.unitsSold,
      revenueCents: cat.revenueCents,
      sharePercent: revenueCents > 0 ? Math.round((cat.revenueCents / revenueCents) * 100) : 0,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents);

  return {
    revenueCents,
    cogsCents,
    grossProfitCents,
    grossMarginPercent,
    expensesCents,
    netCashflowCents: revenueCents - expensesCents,
    confirmedOrdersCount,
    averageTicketCents,
    pendingOrdersCount,
    inventoryCostCapitalCents,
    inventoryRetailPotentialCents,
    expenseSlices,
    sellerSlices,
    catalogSalesCents,
    manualSalesCents,
    timelineBuckets: buildTimelineBuckets(periodOrders, periodExpenses, input.range),
    topProducts,
    categoryPerformance,
    periodOrders,
    periodExpenses,
  };
}

function escapeCsv(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

/**
 * Generates an Excel-friendly UTF-8 CSV report for orders and expenses in the selected period.
 */
export function buildCashflowCsv(analytics: DashboardAnalytics): string {
  const rows: string[] = ['Tipo,Fecha,Codigo / Categoria,Detalle,Socio,Monto'];

  for (const order of analytics.periodOrders) {
    rows.push(
      [
        'Venta',
        toLocalDayKey(order.confirmedAt ?? order.createdAt),
        order.orderCode,
        order.customerName,
        order.sellerSlug,
        fromCents(order.totalCents).toFixed(2),
      ]
        .map(escapeCsv)
        .join(','),
    );
  }

  for (const exp of analytics.periodExpenses) {
    rows.push(
      [
        'Gasto',
        exp.expenseDate,
        EXPENSE_CATEGORY_LABELS[exp.category],
        exp.description,
        exp.createdByName,
        (-fromCents(exp.amountCents)).toFixed(2),
      ]
        .map(escapeCsv)
        .join(','),
    );
  }

  return `\uFEFF${rows.join('\n')}`;
}
