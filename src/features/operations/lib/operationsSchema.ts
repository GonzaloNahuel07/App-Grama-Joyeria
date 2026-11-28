import { z } from 'zod';

export const expenseFormSchema = z.object({
  category: z.enum(['inventory', 'packaging', 'shipping', 'marketing', 'other']),
  description: z.string().trim().min(2, 'Describí brevemente el gasto o reinversión.'),
  amount: z.number().finite().positive('El monto debe ser mayor a cero.'),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ingresá una fecha válida.'),
});

export const manualSaleSchema = z.object({
  sellerSlug: z.string().trim().min(1, 'Seleccioná quién concretó la venta.'),
  customerName: z.string().trim().min(2, 'Ingresá el nombre del cliente o canal de venta.'),
  customerPhone: z.string().trim().max(40),
  deliveryMethod: z.string().trim().min(1, 'Indicá cómo se entrega.'),
  paymentMethod: z.string().trim().min(1, 'Indicá el medio de pago.'),
  notes: z.string().trim().max(400),
});

export const partnerNoteSchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, 'Escribí un mensaje de al menos 2 caracteres.')
    .max(400, 'El mensaje no puede superar los 400 caracteres.'),
});
