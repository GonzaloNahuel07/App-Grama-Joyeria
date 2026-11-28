import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { storeService } from '../../../services';
import { toCents } from '../../../shared/lib/money';
import type { ExpenseCategory } from '../../../shared/types/domain';
import { expenseFormSchema } from '../lib/operationsSchema';
import { EXPENSE_CATEGORY_LABELS } from '../lib/operationsUtils';

interface ExpenseFormModalProps {
  onClose: () => void;
  onCreated: () => void;
}

const CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[];

/**
 * Modal for recording business expenses and inventory reinvestments.
 */
export function ExpenseFormModal({ onClose, onCreated }: ExpenseFormModalProps) {
  const today = new Date().toISOString().slice(0, 10);

  const [category, setCategory] = useState<ExpenseCategory>('inventory');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [expenseDate, setExpenseDate] = useState(today);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = expenseFormSchema.safeParse({
      category,
      description,
      amount: Number(amountInput || '0'),
      expenseDate,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Revisá los datos del gasto.');
      return;
    }

    const v = parsed.data;
    setIsSubmitting(true);
    try {
      await storeService.createExpense({
        category: v.category,
        description: v.description,
        amountCents: toCents(v.amount),
        expenseDate: v.expenseDate,
      });
      onCreated();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No pudimos guardar el gasto.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-line bg-card p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2 id="expense-modal-title" className="text-base font-bold">
              Registrar gasto o reinversión
            </h2>
            <p className="text-xs text-muted">
              Queda registrado con tu usuario para controlar cuánto reinvierten y cuánto ganan.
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label htmlFor="exp-cat" className="block text-xs font-semibold">
              Categoría *
            </label>
            <select
              id="exp-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="exp-desc" className="block text-xs font-semibold">
              Detalle / concepto *
            </label>
            <input
              id="exp-desc"
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Reposición proveedor mayorista / Bolsitas / Envío"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="exp-amount" className="block text-xs font-semibold">
                Monto ($) *
              </label>
              <input
                id="exp-amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="exp-date" className="block text-xs font-semibold">
                Fecha *
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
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
              {isSubmitting ? 'Guardando...' : 'Guardar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
