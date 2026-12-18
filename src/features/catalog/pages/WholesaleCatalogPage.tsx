import { Check, Gem, Lock, MessageCircle, Plus, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../../../app/providers/useApp';
import { useCart } from '../../../app/providers/useCart';
import { storeService } from '../../../services';
import { formatMoney } from '../../../shared/lib/money';
import type { Category, WholesaleCatalogProduct } from '../../../shared/types/domain';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { filterPublicProducts } from '../lib/cartUtils';
import { buildWhatsAppUrl } from '../lib/sellerContext';
import { calculateWholesaleCartSummary } from '../lib/wholesaleUtils';

/**
 * Exclusive wholesale storefront gated by partner-shared access code or URL link.
 */
export function WholesaleCatalogPage() {
  const { activeSeller, publicMeta } = useApp();
  const { items, wholesaleAccessCode, setWholesaleAccessCode, addProduct } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlCode = searchParams.get('codigo')?.trim() ?? '';
  const initialCode = urlCode || wholesaleAccessCode || '';

  const [codeInput, setCodeInput] = useState(initialCode);
  const [unlockedCode, setUnlockedCode] = useState<string | null>(initialCode || null);
  const [loadedCode, setLoadedCode] = useState<string | null>(null);
  const [products, setProducts] = useState<WholesaleCatalogProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [detailProduct, setDetailProduct] = useState<WholesaleCatalogProduct | null>(null);

  const isLoading = Boolean(
    publicMeta.settings.wholesaleEnabled && unlockedCode && loadedCode !== unlockedCode,
  );

  useEffect(() => {
    if (!publicMeta.settings.wholesaleEnabled || !unlockedCode) {
      return;
    }

    let active = true;
    storeService
      .getWholesaleCatalog(unlockedCode)
      .then((catalog) => {
        if (!active) return;
        setProducts(catalog.products);
        setCategories(catalog.categories);
        setAuthError(null);
        setLoadedCode(unlockedCode);
        setWholesaleAccessCode(unlockedCode);
      })
      .catch((error) => {
        if (!active) return;
        setUnlockedCode(null);
        setLoadedCode(null);
        setWholesaleAccessCode(null);
        setAuthError(
          error instanceof Error ? error.message : 'No pudimos validar el código mayorista.',
        );
      });

    return () => {
      active = false;
    };
  }, [publicMeta.settings.wholesaleEnabled, unlockedCode, setWholesaleAccessCode]);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat.name])),
    [categories],
  );

  const cartQtyMap = useMemo(
    () => new Map(items.map((item) => [item.productId, item.qty])),
    [items],
  );

  const filteredProducts = useMemo(
    () =>
      filterPublicProducts(products, {
        query,
        categoryId: selectedCategory,
        onlyInStock: true,
      }),
    [products, query, selectedCategory],
  );

  const wholesaleSummary = useMemo(
    () => calculateWholesaleCartSummary(items, publicMeta.settings.wholesaleMinOrderCents),
    [items, publicMeta.settings.wholesaleMinOrderCents],
  );

  function handleUnlockSubmit(event: FormEvent) {
    event.preventDefault();
    const clean = codeInput.trim();
    if (!clean) {
      setAuthError('Ingresá el código de acceso mayorista.');
      return;
    }
    setAuthError(null);
    setLoadedCode(null);
    setUnlockedCode(clean);
    if (urlCode) {
      searchParams.delete('codigo');
      setSearchParams(searchParams, { replace: true });
    }
  }

  const consultUrl = activeSeller?.whatsappNumber
    ? buildWhatsAppUrl(
        activeSeller.whatsappNumber,
        `Hola ${activeSeller.fullName}! Quiero consultar por compras mayoristas en ${publicMeta.settings.businessName}.`,
      )
    : null;

  if (!publicMeta.settings.wholesaleEnabled) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-card p-6 text-center space-y-3">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-surface border border-line text-muted">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="text-base font-bold">Sección Mayorista cerrada temporalmente</h1>
        <p className="text-xs text-muted">
          Por el momento solo estamos tomando pedidos minoristas desde el catálogo principal.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Link
            to="/"
            className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-brand-ink"
          >
            Ir al catálogo
          </Link>
          {consultUrl ? (
            <a
              href={consultUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink"
            >
              Consultar por WhatsApp
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  if (!unlockedCode || authError) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <section className="rounded-2xl border border-line bg-card p-6 space-y-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Acceso Mayorista
            </span>
            <h1 className="text-lg font-bold tracking-tight">Lista de Precios Mayorista</h1>
            <p className="text-xs text-muted">
              Ingresá el código que te compartió{' '}
              <strong className="text-ink">{activeSeller?.fullName ?? 'el equipo'}</strong> para ver
              los precios especiales.
            </p>
          </div>

          {authError ? (
            <div
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {authError}
            </div>
          ) : null}

          <form onSubmit={handleUnlockSubmit} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="wholesale-code" className="block text-xs font-semibold">
                Código mayorista
              </label>
              <input
                id="wholesale-code"
                type="text"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Ej. GRAMA-MAYOR"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-mono uppercase outline-none focus:border-brand"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-brand-ink hover:opacity-90 cursor-pointer"
            >
              {isLoading ? 'Verificando...' : 'Ingresar a lista mayorista'}
            </button>
          </form>

          {consultUrl ? (
            <div className="border-t border-line pt-3 text-center">
              <a
                href={consultUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink underline"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ¿No tenés código? Pedilo a {activeSeller?.fullName} por WhatsApp
              </a>
            </div>
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Wholesale banner */}
      <section className="rounded-2xl border border-line bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Catálogo Mayorista habilitado
          </span>
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">
            {publicMeta.settings.businessName} · Precios Especiales
          </h1>
          <p className="text-xs text-muted">
            Atención: <strong className="text-ink">{activeSeller?.fullName ?? 'Equipo'}</strong>
            {publicMeta.settings.wholesaleMinOrderCents > 0
              ? ` · Compra mínima mayorista: ${formatMoney(publicMeta.settings.wholesaleMinOrderCents)}`
              : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setUnlockedCode(null);
            setWholesaleAccessCode(null);
          }}
          className="inline-flex min-h-[40px] w-full sm:w-auto items-center justify-center self-start rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
        >
          Salir de modo mayorista
        </button>
      </section>

      {/* Search & Category filters */}
      <section className="space-y-3">
        <div className="relative w-full md:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar accesorio mayorista..."
            className="w-full rounded-xl border border-line bg-card py-2.5 pl-9 pr-3 text-xs outline-none focus:border-brand"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`inline-flex min-h-[36px] shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'border-brand bg-brand text-brand-ink'
                : 'border-line bg-card text-ink hover:bg-line/40'
            }`}
          >
            Todas
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedCategory === cat.id
                  ? 'border-brand bg-brand text-brand-ink'
                  : 'border-line bg-card text-ink hover:bg-line/40'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </section>

      {/* Wholesale products grid */}
      {isLoading ? (
        <p className="text-sm text-muted">Cargando precios mayoristas...</p>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-7 text-center space-y-2">
          <p className="text-sm font-bold">Lista mayorista en preparación</p>
          <p className="text-xs text-muted">
            Todavía no hay productos cargados en el catálogo mayorista. Consultanos por WhatsApp
            para novedades.
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-6 text-center space-y-2">
          <p className="text-sm font-bold">No encontramos accesorios mayoristas con ese filtro</p>
          <p className="text-xs text-muted">
            Probá buscar con otra palabra o seleccionar «Todas» las categorías.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredProducts.map((product) => {
            const cover = product.images[0];
            const categoryName = product.categoryId
              ? (categoryMap.get(product.categoryId) ?? 'Accesorios')
              : 'Accesorios';
            const inCartQty = cartQtyMap.get(product.id) ?? 0;
            const hasSpecialPrice =
              product.wholesalePriceCents !== null &&
              product.wholesalePriceCents < product.retailPriceCents;
            const minQty = product.wholesaleMinQty ?? 1;
            const firstAddQty = Math.min(product.stockQty, inCartQty === 0 ? minQty : 1);
            const canAddMore = product.stockQty > 0 && inCartQty < product.stockQty;

            return (
              <article
                key={product.id}
                className="flex flex-col justify-between rounded-2xl border border-line bg-card p-2.5 sm:p-3 gap-2.5"
              >
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setDetailProduct(product)}
                    className="block w-full overflow-hidden rounded-xl border border-line bg-surface cursor-pointer text-left"
                  >
                    {cover ? (
                      <img
                        src={cover.publicUrl}
                        alt={product.name}
                        className="aspect-square w-full object-cover"
                      />
                    ) : (
                      <div className="aspect-square w-full flex items-center justify-center text-muted">
                        <Gem className="h-8 w-8" aria-hidden="true" />
                      </div>
                    )}
                  </button>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs text-muted">{categoryName}</span>
                      {hasSpecialPrice ? (
                        <span className="shrink-0 rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">
                          {minQty > 1 ? `Mín. ${minQty} u.` : 'Mayorista'}
                        </span>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => setDetailProduct(product)}
                      className="block text-left text-xs sm:text-sm font-bold leading-snug text-ink hover:underline cursor-pointer"
                    >
                      {product.name}
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-line/70 pt-2">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      {hasSpecialPrice && product.wholesalePriceCents !== null ? (
                        <>
                          <div className="text-xs line-through text-muted">
                            {formatMoney(product.retailPriceCents)}
                          </div>
                          <div className="text-sm font-bold text-ok">
                            {formatMoney(product.wholesalePriceCents)}
                          </div>
                        </>
                      ) : (
                        <div className="text-sm font-bold text-ink">
                          {formatMoney(product.retailPriceCents)}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!canAddMore}
                      onClick={() => addProduct(product, firstAddQty)}
                      className="inline-flex min-h-[38px] w-full sm:w-auto items-center justify-center gap-1 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-brand-ink transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {inCartQty > 0 ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{inCartQty} en pedido</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{firstAddQty > 1 ? `Sumar ${firstAddQty}` : 'Sumar'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Wholesale cart summary bar */}
      {items.length > 0 ? (
        <div className="rounded-2xl border border-brand/25 bg-card p-4 flex flex-col items-stretch sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <div className="font-bold text-ink">
              Total mayorista: {formatMoney(wholesaleSummary.wholesaleTotalCents)}{' '}
              {wholesaleSummary.savingsCents > 0 ? (
                <span className="text-ok">
                  (Ahorrás {formatMoney(wholesaleSummary.savingsCents)})
                </span>
              ) : null}
            </div>
            {!wholesaleSummary.meetsMinOrder ? (
              <div className="text-warn font-medium">
                Faltan {formatMoney(wholesaleSummary.missingForMinCents)} para alcanzar la compra
                mínima mayorista.
              </div>
            ) : (
              <div className="text-ok font-medium">¡Ya superás la compra mínima mayorista!</div>
            )}
          </div>

          <Link
            to="/pedido?modo=mayorista"
            className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-brand-ink hover:opacity-90"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Finalizar pedido mayorista
          </Link>
        </div>
      ) : null}

      {detailProduct ? (
        <ProductDetailModal
          product={detailProduct}
          categoryName={
            detailProduct.categoryId
              ? (categoryMap.get(detailProduct.categoryId) ?? 'Accesorios')
              : 'Accesorios'
          }
          activeSeller={activeSeller}
          businessName={publicMeta.settings.businessName}
          inCartQty={cartQtyMap.get(detailProduct.id) ?? 0}
          onAddToCart={addProduct}
          onClose={() => setDetailProduct(null)}
        />
      ) : null}
    </div>
  );
}
