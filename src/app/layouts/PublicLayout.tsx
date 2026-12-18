import { Gem, Lock, ShoppingBag, Sparkles, Truck } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { BrandMark } from '../../shared/components/BrandMark';
import { useApp } from '../providers/useApp';
import { useCart } from '../providers/useCart';

const BASE_NAV_ITEMS = [
  { to: '/', label: 'Catálogo', icon: Gem },
  { to: '/envios', label: 'Envíos', icon: Truck },
  { to: '/pedido', label: 'Pedido', icon: ShoppingBag },
] as const;

function desktopNavClass({ isActive }: { isActive: boolean }): string {
  return `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
    isActive ? 'bg-brand text-brand-ink' : 'text-muted hover:bg-line/60 hover:text-ink'
  }`;
}

function mobileNavClass({ isActive }: { isActive: boolean }): string {
  return `relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition ${
    isActive ? 'bg-brand/5 text-ink font-semibold' : 'text-muted'
  }`;
}

/**
 * Mobile-first public storefront layout with live cart counter, optional wholesale entry, and dynamic brand mark.
 */
export function PublicLayout() {
  const { publicMeta, activeSeller } = useApp();
  const { itemCount, wholesaleAccessCode } = useCart();
  const { settings } = publicMeta;

  const checkoutPath = wholesaleAccessCode ? '/pedido?modo=mayorista' : '/pedido';

  return (
    <div className="min-h-dvh flex flex-col bg-surface text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <BrandMark logoUrl={settings.brandLogoUrl} businessName={settings.businessName} />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight">
                {settings.businessName}
              </div>
              <div className="truncate text-xs text-muted">
                {activeSeller
                  ? `Atención: ${activeSeller.fullName}`
                  : settings.brandTagline || 'Catálogo digital'}
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Navegación principal">
            {BASE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCartTab = item.to === '/pedido';
              const target = isCartTab ? checkoutPath : item.to;
              return (
                <NavLink
                  key={item.to}
                  to={target}
                  end={item.to === '/'}
                  className={desktopNavClass}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                  {isCartTab && itemCount > 0 ? (
                    <span className="rounded-full bg-accent px-1.5 py-0.5 text-xs font-bold leading-none text-brand-ink">
                      {itemCount}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}

            {settings.wholesaleEnabled ? (
              <NavLink to="/mayorista" className={desktopNavClass}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Mayorista</span>
              </NavLink>
            ) : null}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-6 md:py-7 md:pb-8">
        <Outlet />
      </main>

      <footer className="border-t border-line/50 px-4 py-4 pb-24 md:pb-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-[11px] text-muted">
          <span className="truncate">
            {settings.businessName} · {settings.brandTagline || 'Accesorios seleccionados'}
          </span>
          <Link
            to="/admin"
            aria-label="Acceso privado"
            title="Acceso privado"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted/40 transition hover:bg-line/40 hover:text-ink"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </footer>

      <nav
        className={`fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-card/95 backdrop-blur md:hidden ${
          settings.wholesaleEnabled ? 'grid-cols-4' : 'grid-cols-3'
        }`}
        aria-label="Navegación móvil"
      >
        {BASE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCartTab = item.to === '/pedido';
          const target = isCartTab ? checkoutPath : item.to;
          return (
            <NavLink key={item.to} to={target} end={item.to === '/'} className={mobileNavClass}>
              <span className="relative inline-flex">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {isCartTab && itemCount > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand-ink">
                    {itemCount}
                  </span>
                ) : null}
              </span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {settings.wholesaleEnabled ? (
          <NavLink to="/mayorista" className={mobileNavClass}>
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            <span>Mayorista</span>
          </NavLink>
        ) : null}
      </nav>
    </div>
  );
}
