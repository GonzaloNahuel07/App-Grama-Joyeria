import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  parseSellerSlugFromSearch,
  persistSellerSlug,
  readStoredSellerSlug,
  resolveActiveSeller,
} from '../../features/catalog/lib/sellerContext';
import { getReplenishmentQueue } from '../../features/inventory/lib/inventoryUtils';
import { storeService } from '../../services';
import type { PublicCatalogMeta } from '../../services/storeRepository';
import { applyBrandTheme } from '../../shared/lib/brandThemes';
import type { AuthSession, StoreSettings } from '../../shared/types/domain';
import { AppContext, type AppContextValue } from './useApp';

const EMPTY_META: PublicCatalogMeta = {
  sellers: [],
  settings: {
    businessName: 'Grama Joyería',
    instagramHandle: '@gramajoyeria',
    contactEmail: '',
    defaultSellerSlug: 'nahuel',
    shippingMethods: [],
    wholesaleEnabled: false,
    wholesaleMinOrderCents: 0,
    brandTheme: 'neutral',
    brandTagline: 'Accesorios de diseño',
    brandLogoUrl: '',
  },
};

export function AppProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [publicMeta, setPublicMeta] = useState<PublicCatalogMeta>(EMPTY_META);
  const [replenishmentAlertCount, setReplenishmentAlertCount] = useState(0);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);

  const refreshPublicMeta = useCallback(async () => {
    const meta = await storeService.getPublicCatalogMeta();
    setPublicMeta(meta);
  }, []);

  const refreshBadgeCounts = useCallback(async () => {
    try {
      const [products, orders] = await Promise.all([
        storeService.getAdminProducts(),
        storeService.getOrders(),
      ]);
      setReplenishmentAlertCount(getReplenishmentQueue(products).length);
      setPendingOrdersCount(orders.filter((o) => o.status === 'pending').length);
    } catch {
      setReplenishmentAlertCount(0);
      setPendingOrdersCount(0);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const current = await storeService.getSession();
    setSession(current);
    if (current) {
      await refreshBadgeCounts();
    } else {
      setReplenishmentAlertCount(0);
      setPendingOrdersCount(0);
    }
  }, [refreshBadgeCounts]);

  useEffect(() => {
    let active = true;
    Promise.all([storeService.getSession(), storeService.getPublicCatalogMeta()])
      .then(async ([currentSession, meta]) => {
        if (!active) return;
        setSession(currentSession);
        setPublicMeta(meta);
        if (currentSession) {
          const [products, orders] = await Promise.all([
            storeService.getAdminProducts(),
            storeService.getOrders(),
          ]);
          if (active) {
            setReplenishmentAlertCount(getReplenishmentQueue(products).length);
            setPendingOrdersCount(orders.filter((o) => o.status === 'pending').length);
          }
        }
      })
      .catch(() => {
        // Keep safe defaults if initial network fetch fails.
      })
      .finally(() => {
        if (active) setIsAuthReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applyBrandTheme(publicMeta.settings.brandTheme);
  }, [publicMeta.settings.brandTheme]);

  useEffect(() => {
    const querySlug = parseSellerSlugFromSearch(location.search);
    if (querySlug) {
      persistSellerSlug(querySlug);
    }
  }, [location.search]);

  const activeSeller = useMemo(
    () =>
      resolveActiveSeller({
        search: location.search,
        storedSlug: readStoredSellerSlug(),
        sellers: publicMeta.sellers,
        defaultSlug: publicMeta.settings.defaultSellerSlug,
      }),
    [location.search, publicMeta.sellers, publicMeta.settings.defaultSellerSlug],
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      const nextSession = await storeService.signInWithPassword(email, password);
      setSession(nextSession);
      await refreshBadgeCounts();
    },
    [refreshBadgeCounts],
  );

  const signInLocalPartner = useCallback(
    async (sellerSlug: string, accessPin: string) => {
      const nextSession = await storeService.signInLocalPartner(sellerSlug, accessPin);
      setSession(nextSession);
      await refreshBadgeCounts();
    },
    [refreshBadgeCounts],
  );

  const signOut = useCallback(async () => {
    await storeService.signOut();
    setSession(null);
    setReplenishmentAlertCount(0);
    setPendingOrdersCount(0);
  }, []);

  const updateLocalSettingsCache = useCallback((settings: StoreSettings) => {
    setPublicMeta((prev) => ({ ...prev, settings }));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      mode: storeService.mode,
      isAuthReady,
      session,
      publicMeta,
      activeSeller,
      replenishmentAlertCount,
      pendingOrdersCount,
      signInWithPassword,
      signInLocalPartner,
      signOut,
      refreshPublicMeta,
      refreshSession,
      refreshBadgeCounts,
      updateLocalSettingsCache,
    }),
    [
      isAuthReady,
      session,
      publicMeta,
      activeSeller,
      replenishmentAlertCount,
      pendingOrdersCount,
      signInWithPassword,
      signInLocalPartner,
      signOut,
      refreshPublicMeta,
      refreshSession,
      refreshBadgeCounts,
      updateLocalSettingsCache,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
