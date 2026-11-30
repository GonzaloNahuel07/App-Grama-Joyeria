import { describe, expect, it } from 'vitest';
import {
  CHECKOUT_PAYMENT_METHODS,
  DEFAULT_SHIPPING_METHODS,
  isUberMotoMethod,
  normalizeShippingMethods,
} from './checkoutOptions';

describe('checkoutOptions', () => {
  it('migrates legacy pickup and courier names while removing correo and a coordinar', () => {
    const result = normalizeShippingMethods([
      { id: 'pickup', title: 'Retiro en punto de entrega', description: 'Sin costo' },
      { id: 'courier', title: 'Envío por cadetería / moto', description: 'En el día' },
      { id: 'mail', title: 'Correo a todo el país', description: 'Nacional' },
      { id: 'other', title: 'A coordinar', description: 'Luego' },
    ]);

    expect(result.map((item) => item.title)).toEqual(['Retiro en Lomas de Tafí', 'Uber Moto']);
  });

  it('falls back to default Lomas de Tafí and Uber Moto methods when empty', () => {
    expect(normalizeShippingMethods([])).toEqual(DEFAULT_SHIPPING_METHODS);
  });

  it('detects Uber Moto selections and exposes only Transferencia and Efectivo payments', () => {
    expect(isUberMotoMethod('Uber Moto')).toBe(true);
    expect(isUberMotoMethod('Retiro en Lomas de Tafí')).toBe(false);
    expect(CHECKOUT_PAYMENT_METHODS).toEqual(['Transferencia bancaria', 'Efectivo']);
  });
});
