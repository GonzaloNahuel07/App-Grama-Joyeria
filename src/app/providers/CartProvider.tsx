import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  addProductToCart,
  calculateCartTotals,
  updateCartQuantity,
} from '../../features/catalog/lib/cartUtils';
import type {
  CartItem,
  PublicCatalogProduct,
  WholesaleCatalogProduct,
} from '../../shared/types/domain';
import { CartContext, type CartContextValue } from './useCart';

const CART_STORAGE_KEY = 'grama.public.cart.v1';
const WHOLESALE_CODE_KEY = 'grama.wholesale.code.v1';

function readInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

function readInitialWholesaleCode(): string | null {
  try {
    const raw = window.sessionStorage.getItem(WHOLESALE_CODE_KEY);
    return raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readInitialCart);
  const [wholesaleAccessCode, setWholesaleCodeState] = useState<string | null>(
    readInitialWholesaleCode,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota failures.
    }
  }, [items]);

  const setWholesaleAccessCode = useCallback((code: string | null) => {
    const clean = code ? code.trim() : null;
    setWholesaleCodeState(clean && clean.length > 0 ? clean : null);
    try {
      if (clean && clean.length > 0) {
        window.sessionStorage.setItem(WHOLESALE_CODE_KEY, clean);
      } else {
        window.sessionStorage.removeItem(WHOLESALE_CODE_KEY);
      }
    } catch {
      // Ignore storage unavailability.
    }
  }, []);

  const addProduct = useCallback(
    (product: PublicCatalogProduct | WholesaleCatalogProduct, qty = 1) => {
      setItems((prev) => addProductToCart(prev, product, qty));
    },
    [],
  );

  const setItemQty = useCallback((productId: string, qty: number) => {
    setItems((prev) => updateCartQuantity(prev, productId, qty));
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totals = useMemo(() => calculateCartTotals(items), [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount: totals.itemCount,
      totalCents: totals.totalCents,
      wholesaleAccessCode,
      setWholesaleAccessCode,
      addProduct,
      setItemQty,
      removeItem,
      clearCart,
    }),
    [
      items,
      totals.itemCount,
      totals.totalCents,
      wholesaleAccessCode,
      setWholesaleAccessCode,
      addProduct,
      setItemQty,
      removeItem,
      clearCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
