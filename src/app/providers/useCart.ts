import { createContext, useContext } from 'react';
import type {
  CartItem,
  PublicCatalogProduct,
  WholesaleCatalogProduct,
} from '../../shared/types/domain';

type AddableProduct = PublicCatalogProduct | WholesaleCatalogProduct;

export interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  totalCents: number;
  wholesaleAccessCode: string | null;
  setWholesaleAccessCode: (code: string | null) => void;
  addProduct: (product: AddableProduct, qty?: number) => void;
  setItemQty: (productId: string, qty: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
}

export const CartContext = createContext<CartContextValue | null>(null);

/**
 * Accesses the customer's persisted catalog order cart and wholesale session code.
 */
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider.');
  }
  return ctx;
}
