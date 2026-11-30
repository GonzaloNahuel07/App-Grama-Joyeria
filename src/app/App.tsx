import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CatalogHomePage } from '../features/catalog/pages/CatalogHomePage';
import { PublicLayout } from './layouts/PublicLayout';
import { AppProvider } from './providers/AppProvider';
import { CartProvider } from './providers/CartProvider';

const WholesaleCatalogPage = lazy(() =>
  import('../features/catalog/pages/WholesaleCatalogPage').then((module) => ({
    default: module.WholesaleCatalogPage,
  })),
);
const CheckoutPage = lazy(() =>
  import('../features/catalog/pages/CheckoutPage').then((module) => ({
    default: module.CheckoutPage,
  })),
);
const ShippingContactPage = lazy(() =>
  import('../features/catalog/pages/ShippingContactPage').then((module) => ({
    default: module.ShippingContactPage,
  })),
);
const LoginPage = lazy(() =>
  import('../features/auth/pages/LoginPage').then((module) => ({
    default: module.LoginPage,
  })),
);
const AdminLayout = lazy(() =>
  import('./layouts/AdminLayout').then((module) => ({
    default: module.AdminLayout,
  })),
);
const AdminDashboardPage = lazy(() =>
  import('../features/admin/pages/AdminDashboardPage').then((module) => ({
    default: module.AdminDashboardPage,
  })),
);
const AdminStockPage = lazy(() =>
  import('../features/admin/pages/AdminStockPage').then((module) => ({
    default: module.AdminStockPage,
  })),
);
const AdminOrdersPage = lazy(() =>
  import('../features/admin/pages/AdminOrdersPage').then((module) => ({
    default: module.AdminOrdersPage,
  })),
);
const AdminSettingsPage = lazy(() =>
  import('../features/admin/pages/AdminSettingsPage').then((module) => ({
    default: module.AdminSettingsPage,
  })),
);

const routeFallback = (
  <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-muted">
    Cargando sección...
  </div>
);

function withSuspense(node: ReactNode) {
  return <Suspense fallback={routeFallback}>{node}</Suspense>;
}

/**
 * Root application router separating the public storefront, wholesale section, and partner admin area.
 */
export function App() {
  return (
    <AppProvider>
      <CartProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<CatalogHomePage />} />
            <Route path="mayorista" element={withSuspense(<WholesaleCatalogPage />)} />
            <Route path="envios" element={withSuspense(<ShippingContactPage />)} />
            <Route path="pedido" element={withSuspense(<CheckoutPage />)} />
          </Route>

          <Route path="login" element={withSuspense(<LoginPage />)} />

          <Route path="admin" element={withSuspense(<AdminLayout />)}>
            <Route index element={withSuspense(<AdminDashboardPage />)} />
            <Route path="stock" element={withSuspense(<AdminStockPage />)} />
            <Route path="pedidos" element={withSuspense(<AdminOrdersPage />)} />
            <Route path="config" element={withSuspense(<AdminSettingsPage />)} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CartProvider>
    </AppProvider>
  );
}
