import type { ShippingMethodInfo } from '../../../shared/types/domain';

export const DEFAULT_SHIPPING_METHODS: ShippingMethodInfo[] = [
  {
    id: 'pickup',
    title: 'Retiro en Lomas de Tafí',
    description: 'Sin costo, coordinando día y horario tras confirmar tu pedido.',
  },
  {
    id: 'courier',
    title: 'Uber Moto',
    description: 'Envío por moto a domicilio (el envío se abona en efectivo al llegar).',
  },
];

export const TRANSFER_PAYMENT_METHOD = 'Transferencia bancaria';
export const CASH_PAYMENT_METHOD = 'Efectivo';

export const CHECKOUT_PAYMENT_METHODS = [TRANSFER_PAYMENT_METHOD, CASH_PAYMENT_METHOD] as const;

/**
 * Returns true when the selected delivery option corresponds to Uber Moto courier delivery.
 */
export function isUberMotoMethod(methodTitle: string): boolean {
  return /uber\s*moto/i.test(methodTitle.trim());
}

/**
 * Migrates legacy delivery labels and filters out discontinued mail/unscheduled options.
 */
export function normalizeShippingMethods(methods: ShippingMethodInfo[]): ShippingMethodInfo[] {
  const normalized = methods
    .filter((method) => {
      const id = method.id.trim().toLowerCase();
      const title = method.title.trim();
      return (
        title.length > 0 && id !== 'mail' && !/correo/i.test(title) && !/a\s*coordinar/i.test(title)
      );
    })
    .map((method) => {
      const id = method.id.trim().toLowerCase();
      const title = method.title.trim();

      if (id === 'pickup' || /retiro en punto/i.test(title)) {
        return {
          ...method,
          title: 'Retiro en Lomas de Tafí',
        };
      }

      if (id === 'courier' || /cadeter/i.test(title)) {
        return {
          ...method,
          title: 'Uber Moto',
          description: 'Envío por moto a domicilio (el envío se abona en efectivo al llegar).',
        };
      }

      return method;
    });

  return normalized.length > 0 ? normalized : DEFAULT_SHIPPING_METHODS;
}
