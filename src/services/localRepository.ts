import {
  DEFAULT_SHIPPING_METHODS,
  normalizeShippingMethods,
} from '../features/catalog/lib/checkoutOptions';
import { resolveEffectiveUnitPrice } from '../features/catalog/lib/wholesaleUtils';
import { compressProductImage } from '../features/inventory/lib/imageCompression';
import { slugifyText } from '../features/inventory/lib/inventoryUtils';
import { EXPENSE_CATEGORY_LABELS } from '../features/operations/lib/operationsUtils';
import { formatMoney } from '../shared/lib/money';
import type {
  ActivityLog,
  AuthSession,
  Category,
  CreatedCatalogOrder,
  Expense,
  Order,
  OrderItem,
  PartnerNote,
  PartnerProfile,
  Product,
  ProductImage,
  PublicCatalogProduct,
  StoreSettings,
  WholesaleCatalogProduct,
} from '../shared/types/domain';
import type {
  CatalogOrderSubmitInput,
  ExpenseCreateInput,
  ManualSaleSubmitInput,
  PartnerUpdateInput,
  ProductSaveInput,
  PublicCatalogData,
  PublicCatalogMeta,
  StoreRepository,
  WholesaleCatalogData,
} from './storeRepository';

const STORAGE_KEYS = {
  partners: 'grama.local.partners.v2',
  settings: 'grama.local.settings.v2',
  wholesaleCode: 'grama.local.wholesaleCode.v1',
  sessionSlug: 'grama.local.sessionSlug.v2',
  categories: 'grama.local.categories.v2',
  products: 'grama.local.products.v2',
  orders: 'grama.local.orders.v2',
  expenses: 'grama.local.expenses.v2',
  notes: 'grama.local.notes.v2',
  activity: 'grama.local.activity.v2',
} as const;

const DEFAULT_PARTNERS: PartnerProfile[] = [
  {
    id: 'local-nahuel',
    fullName: 'Nahuel',
    sellerSlug: 'nahuel',
    whatsappNumber: '5493815104284',
    role: 'owner',
    isActive: true,
  },
  {
    id: 'local-lourdes',
    fullName: 'Lourdes',
    sellerSlug: 'lourdes',
    whatsappNumber: '5493815125590',
    role: 'partner',
    isActive: true,
  },
];

const DEFAULT_SETTINGS: StoreSettings = {
  businessName: 'Grama Joyería',
  instagramHandle: '@gramajoyeria',
  contactEmail: '',
  defaultSellerSlug: 'nahuel',
  shippingMethods: DEFAULT_SHIPPING_METHODS,
  wholesaleEnabled: true,
  wholesaleMinOrderCents: 3000000,
  brandTheme: 'neutral',
  brandTagline: 'Accesorios de diseño',
  brandLogoUrl: '',
};

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-anillos', name: 'Anillos', slug: 'anillos', sortOrder: 1, isActive: true },
  { id: 'cat-aros', name: 'Aros', slug: 'aros', sortOrder: 2, isActive: true },
  { id: 'cat-cadenas', name: 'Cadenas', slug: 'cadenas', sortOrder: 3, isActive: true },
  { id: 'cat-pulseras', name: 'Pulseras', slug: 'pulseras', sortOrder: 4, isActive: true },
  { id: 'cat-conjuntos', name: 'Conjuntos', slug: 'conjuntos', sortOrder: 5, isActive: true },
];

const SEED_TIMESTAMP = '2026-11-26T15:00:00.000Z';

const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 'prod-anillo-regulable',
    sku: 'AN-001',
    name: 'Anillo Regulable Acero Blanco',
    slug: 'anillo-regulable-acero-blanco',
    description: 'Diseño moderno regulable y liviano, ideal para uso diario o regalo.',
    materialDetails: 'Acero blanco · Talle regulable · Aplique cristal strass',
    categoryId: 'cat-anillos',
    costCents: 920000,
    retailPriceCents: 1850000,
    wholesalePriceCents: 1450000,
    wholesaleMinQty: 3,
    stockQty: 6,
    minStockQty: 3,
    isActive: true,
    images: [],
    createdBy: 'local-nahuel',
    updatedBy: 'local-nahuel',
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'prod-cadena-eslabones',
    sku: 'CAD-014',
    name: 'Cadena Eslabones Acero',
    slug: 'cadena-eslabones-acero',
    description: 'Cadena versátil de eslabones finos resistente al agua.',
    materialDetails: 'Acero quirúrgico · Largo 45cm · Cierre mosquetón',
    categoryId: 'cat-cadenas',
    costCents: 1180000,
    retailPriceCents: 2450000,
    wholesalePriceCents: 1950000,
    wholesaleMinQty: 2,
    stockQty: 2,
    minStockQty: 4,
    isActive: true,
    images: [],
    createdBy: 'local-lourdes',
    updatedBy: 'local-lourdes',
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'prod-aros-argolla',
    sku: 'AR-008',
    name: 'Aros Argolla Acero Lisos',
    slug: 'aros-argolla-acero-lisos',
    description: 'Argollas livianas de 18mm con cierre clic seguro.',
    materialDetails: 'Acero quirúrgico hipoalergénico · Diámetro 18mm',
    categoryId: 'cat-aros',
    costCents: 590000,
    retailPriceCents: 1290000,
    wholesalePriceCents: 990000,
    wholesaleMinQty: 3,
    stockQty: 9,
    minStockQty: 3,
    isActive: true,
    images: [],
    createdBy: 'local-nahuel',
    updatedBy: 'local-nahuel',
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'prod-pulsera-esclava',
    sku: 'PUL-003',
    name: 'Pulsera Esclava Minimal',
    slug: 'pulsera-esclava-minimal',
    description: 'Pulsera rígida minimalista fácil de combinar.',
    materialDetails: 'Acero inoxidable pulido · Diámetro 60mm',
    categoryId: 'cat-pulseras',
    costCents: 1550000,
    retailPriceCents: 2980000,
    wholesalePriceCents: null,
    wholesaleMinQty: null,
    stockQty: 0,
    minStockQty: 2,
    isActive: true,
    images: [],
    createdBy: 'local-lourdes',
    updatedBy: 'local-lourdes',
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
];

const DEFAULT_ORDERS: Order[] = [
  {
    id: 'ord-seed-1',
    orderCode: 'PED-DEMO01',
    source: 'catalog',
    sellerSlug: 'lourdes',
    assignedProfileId: 'local-lourdes',
    customerName: 'Camila R.',
    customerPhone: '1155553322',
    deliveryMethod: 'Uber Moto',
    deliveryAddress: 'Lomas de Tafí',
    paymentMethod: 'Transferencia bancaria',
    notes: 'Envío de prueba desde catálogo',
    status: 'pending',
    totalCents: 1850000,
    items: [
      {
        id: 'oi-seed-1',
        productId: 'prod-anillo-regulable',
        productNameSnapshot: 'Anillo Regulable Acero Blanco',
        qty: 1,
        unitPriceCents: 1850000,
        unitCostCents: 920000,
      },
    ],
    createdBy: null,
    confirmedBy: null,
    confirmedAt: null,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
  {
    id: 'ord-seed-2',
    orderCode: 'VTA-DEMO02',
    source: 'manual',
    sellerSlug: 'nahuel',
    assignedProfileId: 'local-nahuel',
    customerName: 'Sofía M. (Instagram DM)',
    customerPhone: '',
    deliveryMethod: 'Retiro en Lomas de Tafí',
    deliveryAddress: '',
    paymentMethod: 'Efectivo',
    notes: 'Venta directa de ejemplo',
    status: 'confirmed',
    totalCents: 1290000,
    items: [
      {
        id: 'oi-seed-2',
        productId: 'prod-aros-argolla',
        productNameSnapshot: 'Aros Argolla Acero Lisos',
        qty: 1,
        unitPriceCents: 1290000,
        unitCostCents: 590000,
      },
    ],
    createdBy: 'local-nahuel',
    confirmedBy: 'local-nahuel',
    confirmedAt: SEED_TIMESTAMP,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  },
];

const DEFAULT_EXPENSES: Expense[] = [
  {
    id: 'exp-seed-1',
    category: 'inventory',
    description: 'Compra inicial lote acero quirúrgico',
    amountCents: 1850000,
    expenseDate: '2026-11-26',
    createdBy: 'local-nahuel',
    createdByName: 'Nahuel',
    createdAt: SEED_TIMESTAMP,
  },
];

const DEFAULT_NOTES: PartnerNote[] = [
  {
    id: 'note-seed-1',
    authorId: 'local-lourdes',
    authorName: 'Lourdes',
    message: 'Revisar reposición de Cadena Eslabones Acero antes del viernes.',
    isPinned: true,
    createdAt: SEED_TIMESTAMP,
  },
];

const DEFAULT_ACTIVITY: ActivityLog[] = [
  {
    id: 'act-seed-1',
    actorId: 'local-lourdes',
    actorName: 'Lourdes',
    actionType: 'product_created',
    summary: 'Cargó Cadena Eslabones Acero (stock inicial: 2)',
    entityType: 'product',
    entityId: 'prod-cadena-eslabones',
    createdAt: SEED_TIMESTAMP,
  },
  {
    id: 'act-seed-2',
    actorId: 'local-nahuel',
    actorName: 'Nahuel',
    actionType: 'product_created',
    summary: 'Cargó Anillo Regulable Acero Blanco (stock inicial: 6)',
    entityType: 'product',
    entityId: 'prod-anillo-regulable',
    createdAt: SEED_TIMESTAMP,
  },
];

let migratedToLourdes = false;

function ensureLourdesDefaultsInStorage(): void {
  if (migratedToLourdes) return;
  migratedToLourdes = true;
  try {
    const markerKey = 'grama.local.lourdesMigrated.v1';
    if (!window.localStorage.getItem(markerKey)) {
      const partnersRaw = window.localStorage.getItem(STORAGE_KEYS.partners);
      if (partnersRaw) {
        const partners = JSON.parse(partnersRaw) as PartnerProfile[];
        writeJson(
          STORAGE_KEYS.partners,
          partners.map((p) =>
            p.id === 'local-hermana' || p.sellerSlug === 'hermana'
              ? {
                  ...p,
                  id: p.id === 'local-hermana' ? 'local-lourdes' : p.id,
                  fullName: p.fullName === 'Hermana' ? 'Lourdes' : p.fullName,
                  sellerSlug: p.sellerSlug === 'hermana' ? 'lourdes' : p.sellerSlug,
                }
              : p,
          ),
        );
      }

      if (window.localStorage.getItem(STORAGE_KEYS.sessionSlug) === 'hermana') {
        window.localStorage.setItem(STORAGE_KEYS.sessionSlug, 'lourdes');
      }

      const ordersRaw = window.localStorage.getItem(STORAGE_KEYS.orders);
      if (ordersRaw) {
        const orders = JSON.parse(ordersRaw) as Order[];
        writeJson(
          STORAGE_KEYS.orders,
          orders.map((o) =>
            o.sellerSlug === 'hermana'
              ? {
                  ...o,
                  sellerSlug: 'lourdes',
                  assignedProfileId:
                    o.assignedProfileId === 'local-hermana' ? 'local-lourdes' : o.assignedProfileId,
                }
              : o,
          ),
        );
      }

      const notesRaw = window.localStorage.getItem(STORAGE_KEYS.notes);
      if (notesRaw) {
        const notes = JSON.parse(notesRaw) as PartnerNote[];
        writeJson(
          STORAGE_KEYS.notes,
          notes.map((n) =>
            n.authorId === 'local-hermana' || n.authorName === 'Hermana'
              ? { ...n, authorId: 'local-lourdes', authorName: 'Lourdes' }
              : n,
          ),
        );
      }

      const actRaw = window.localStorage.getItem(STORAGE_KEYS.activity);
      if (actRaw) {
        const act = JSON.parse(actRaw) as ActivityLog[];
        writeJson(
          STORAGE_KEYS.activity,
          act.map((a) =>
            a.actorId === 'local-hermana' || a.actorName === 'Hermana'
              ? { ...a, actorId: 'local-lourdes', actorName: 'Lourdes' }
              : a,
          ),
        );
      }

      window.localStorage.setItem(markerKey, '1');
    }

    const wpMarkerKey = 'grama.local.whatsappSeed.v1';
    if (!window.localStorage.getItem(wpMarkerKey)) {
      const partnersRaw = window.localStorage.getItem(STORAGE_KEYS.partners);
      if (partnersRaw) {
        const partners = JSON.parse(partnersRaw) as PartnerProfile[];
        writeJson(
          STORAGE_KEYS.partners,
          partners.map((p) => {
            if (p.sellerSlug === 'nahuel') return { ...p, whatsappNumber: '5493815104284' };
            if (p.sellerSlug === 'lourdes') return { ...p, whatsappNumber: '5493815125590' };
            return p;
          }),
        );
      }
      window.localStorage.setItem(wpMarkerKey, '1');
    }

    const shippingMarkerKey = 'grama.local.shippingDeliveryV2.v1';
    if (!window.localStorage.getItem(shippingMarkerKey)) {
      const settingsRaw = window.localStorage.getItem(STORAGE_KEYS.settings);
      if (settingsRaw) {
        const parsedSettings = JSON.parse(settingsRaw) as Partial<StoreSettings>;
        const nextMethods = normalizeShippingMethods(
          Array.isArray(parsedSettings.shippingMethods) ? parsedSettings.shippingMethods : [],
        );
        writeJson(STORAGE_KEYS.settings, {
          ...parsedSettings,
          shippingMethods: nextMethods,
        });
      }
      window.localStorage.setItem(shippingMarkerKey, '1');
    }
  } catch {
    // Ignore storage migration errors.
  }
}

function readJson<T>(key: string, fallback: T): T {
  ensureLourdesDefaultsInStorage();
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function loadPartners(): PartnerProfile[] {
  const stored = readJson<PartnerProfile[]>(STORAGE_KEYS.partners, DEFAULT_PARTNERS);
  return stored.length > 0 ? stored : DEFAULT_PARTNERS;
}

function loadSettings(): StoreSettings {
  const stored = readJson<Partial<StoreSettings>>(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    shippingMethods: stored.shippingMethods ?? DEFAULT_SETTINGS.shippingMethods,
  };
}

function loadWholesaleCode(): string {
  ensureLourdesDefaultsInStorage();
  const raw = window.localStorage.getItem(STORAGE_KEYS.wholesaleCode);
  return raw === null ? 'GRAMA-MAYOR' : raw;
}

function loadCategories(): Category[] {
  return readJson<Category[]>(STORAGE_KEYS.categories, DEFAULT_CATEGORIES);
}

function loadProducts(): Product[] {
  return readJson<Product[]>(STORAGE_KEYS.products, DEFAULT_PRODUCTS);
}

function loadOrders(): Order[] {
  return readJson<Order[]>(STORAGE_KEYS.orders, DEFAULT_ORDERS);
}

function loadExpenses(): Expense[] {
  return readJson<Expense[]>(STORAGE_KEYS.expenses, DEFAULT_EXPENSES);
}

function loadNotes(): PartnerNote[] {
  return readJson<PartnerNote[]>(STORAGE_KEYS.notes, DEFAULT_NOTES);
}

function loadActivity(): ActivityLog[] {
  return readJson<ActivityLog[]>(STORAGE_KEYS.activity, DEFAULT_ACTIVITY);
}

function recordLocalActivity(entry: Omit<ActivityLog, 'id' | 'createdAt'>): void {
  const current = loadActivity();
  const next: ActivityLog = {
    ...entry,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  writeJson(STORAGE_KEYS.activity, [next, ...current].slice(0, 60));
}

function getCurrentLocalActor(): PartnerProfile | null {
  ensureLourdesDefaultsInStorage();
  const slug = window.localStorage.getItem(STORAGE_KEYS.sessionSlug);
  if (!slug) return null;
  return loadPartners().find((item) => item.sellerSlug === slug && item.isActive) ?? null;
}

function generateUniqueSlug(baseName: string, usedSlugs: Set<string>): string {
  const base = slugifyText(baseName);
  if (!usedSlugs.has(base)) return base;
  let counter = 2;
  while (usedSlugs.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

/**
 * LocalStorage-backed repository used when Supabase environment variables are not configured.
 */
export const localRepository: StoreRepository = {
  mode: 'local',

  async getPublicCatalogMeta(): Promise<PublicCatalogMeta> {
    const sellers = loadPartners().filter((partner) => partner.isActive);
    return { sellers, settings: loadSettings() };
  },

  async getSession(): Promise<AuthSession | null> {
    const partner = getCurrentLocalActor();
    if (!partner) return null;
    return {
      mode: 'local',
      partner,
      email: `${partner.sellerSlug}@modo-local.grama`,
    };
  },

  async signInWithPassword(): Promise<AuthSession> {
    throw new Error('El inicio con correo requiere configurar Supabase en .env.local.');
  },

  async signInLocalPartner(sellerSlug: string): Promise<AuthSession> {
    const partner = loadPartners().find((item) => item.sellerSlug === sellerSlug && item.isActive);
    if (!partner) {
      throw new Error(`No se encontró un socio activo para "${sellerSlug}".`);
    }
    window.localStorage.setItem(STORAGE_KEYS.sessionSlug, partner.sellerSlug);
    return {
      mode: 'local',
      partner,
      email: `${partner.sellerSlug}@modo-local.grama`,
    };
  },

  async signOut(): Promise<void> {
    window.localStorage.removeItem(STORAGE_KEYS.sessionSlug);
  },

  async getPartners(): Promise<PartnerProfile[]> {
    return loadPartners();
  },

  async updatePartner(partnerId: string, patch: PartnerUpdateInput): Promise<PartnerProfile> {
    const partners = loadPartners();
    const index = partners.findIndex((item) => item.id === partnerId);
    const current = partners[index];
    if (index === -1 || !current) {
      throw new Error('No se encontró el perfil del socio a actualizar.');
    }

    const updated: PartnerProfile = {
      ...current,
      fullName: patch.fullName.trim(),
      sellerSlug: patch.sellerSlug.trim().toLowerCase(),
      whatsappNumber: patch.whatsappNumber.trim(),
      isActive: patch.isActive,
    };

    const duplicateSlug = partners.some(
      (item) => item.id !== partnerId && item.sellerSlug === updated.sellerSlug,
    );
    if (duplicateSlug) {
      throw new Error(`El identificador "${updated.sellerSlug}" ya está asignado a otro socio.`);
    }

    const nextPartners = [...partners];
    nextPartners[index] = updated;
    writeJson(STORAGE_KEYS.partners, nextPartners);

    if (window.localStorage.getItem(STORAGE_KEYS.sessionSlug) === current.sellerSlug) {
      window.localStorage.setItem(STORAGE_KEYS.sessionSlug, updated.sellerSlug);
    }

    return updated;
  },

  async getStoreSettings(): Promise<StoreSettings> {
    return loadSettings();
  },

  async updateStoreSettings(patch: StoreSettings): Promise<StoreSettings> {
    writeJson(STORAGE_KEYS.settings, patch);
    return patch;
  },

  async getCategories(): Promise<Category[]> {
    return loadCategories().sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async createCategory(name: string): Promise<Category> {
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Ingresá un nombre para la categoría.');

    const categories = loadCategories();
    const existing = categories.find((c) => c.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) return existing;

    const usedSlugs = new Set(categories.map((c) => c.slug));
    const created: Category = {
      id: `cat-${Date.now()}`,
      name: cleanName,
      slug: generateUniqueSlug(cleanName, usedSlugs),
      sortOrder: categories.length + 1,
      isActive: true,
    };
    writeJson(STORAGE_KEYS.categories, [...categories, created]);
    return created;
  },

  async getAdminProducts(): Promise<Product[]> {
    return loadProducts().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async saveProduct(input: ProductSaveInput, existingId?: string): Promise<Product> {
    const actor = getCurrentLocalActor();
    const products = loadProducts();
    const now = new Date().toISOString();

    if (existingId) {
      const index = products.findIndex((p) => p.id === existingId);
      const current = products[index];
      if (index === -1 || !current) {
        throw new Error('No encontramos la pieza que querés editar.');
      }
      const updated: Product = {
        ...current,
        ...input,
        updatedBy: actor?.id ?? current.updatedBy,
        updatedAt: now,
      };
      const next = [...products];
      next[index] = updated;
      writeJson(STORAGE_KEYS.products, next);

      recordLocalActivity({
        actorId: actor?.id ?? null,
        actorName: actor?.fullName ?? 'Socio',
        actionType: 'product_updated',
        summary: `Actualizó ${updated.name} (stock: ${updated.stockQty})`,
        entityType: 'product',
        entityId: updated.id,
      });

      return updated;
    }

    const usedSlugs = new Set(products.map((p) => p.slug));
    const created: Product = {
      id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slug: generateUniqueSlug(input.name, usedSlugs),
      ...input,
      images: [],
      createdBy: actor?.id ?? null,
      updatedBy: actor?.id ?? null,
      createdAt: now,
      updatedAt: now,
    };
    writeJson(STORAGE_KEYS.products, [created, ...products]);

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'product_created',
      summary: `Cargó ${created.name} (stock inicial: ${created.stockQty})`,
      entityType: 'product',
      entityId: created.id,
    });

    return created;
  },

  async adjustProductStock(productId: string, delta: number, reason?: string): Promise<Product> {
    const actor = getCurrentLocalActor();
    const products = loadProducts();
    const index = products.findIndex((p) => p.id === productId);
    const current = products[index];
    if (index === -1 || !current) {
      throw new Error('No se encontró el producto.');
    }

    const nextStock = Math.max(0, current.stockQty + delta);
    const updated: Product = {
      ...current,
      stockQty: nextStock,
      updatedBy: actor?.id ?? current.updatedBy,
      updatedAt: new Date().toISOString(),
    };
    const next = [...products];
    next[index] = updated;
    writeJson(STORAGE_KEYS.products, next);

    const diffLabel = delta >= 0 ? `+${delta}` : String(delta);
    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'stock_adjusted',
      summary: `${reason ? `${reason}: ` : ''}${updated.name} (${diffLabel} → ${nextStock} u.)`,
      entityType: 'product',
      entityId: updated.id,
    });

    return updated;
  },

  async deleteProduct(productId: string): Promise<void> {
    const actor = getCurrentLocalActor();
    const products = loadProducts();
    const target = products.find((p) => p.id === productId);
    if (!target) return;

    writeJson(
      STORAGE_KEYS.products,
      products.filter((p) => p.id !== productId),
    );
    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'product_deleted',
      summary: `Eliminó ${target.name} del inventario`,
      entityType: 'product',
      entityId: productId,
    });
  },

  async uploadProductImage(productId: string, file: File): Promise<ProductImage> {
    const compressed = await compressProductImage(file);
    const products = loadProducts();
    const index = products.findIndex((p) => p.id === productId);
    const current = products[index];
    if (index === -1 || !current) {
      throw new Error('No se encontró el producto para asociar la imagen.');
    }

    const image: ProductImage = {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId,
      storagePath: `local/${productId}/${Date.now()}.${compressed.extension}`,
      publicUrl: compressed.dataUrl,
      sortOrder: current.images.length,
    };

    const next = [...products];
    next[index] = {
      ...current,
      images: [...current.images, image],
      updatedAt: new Date().toISOString(),
    };
    writeJson(STORAGE_KEYS.products, next);
    return image;
  },

  async deleteProductImage(image: ProductImage): Promise<void> {
    const products = loadProducts();
    const index = products.findIndex((p) => p.id === image.productId);
    const current = products[index];
    if (index === -1 || !current) return;

    const next = [...products];
    next[index] = {
      ...current,
      images: current.images
        .filter((img) => img.id !== image.id)
        .map((img, idx) => ({ ...img, sortOrder: idx })),
      updatedAt: new Date().toISOString(),
    };
    writeJson(STORAGE_KEYS.products, next);
  },

  async getRecentActivity(limit = 12): Promise<ActivityLog[]> {
    return loadActivity().slice(0, limit);
  },

  async getPublicCatalog(): Promise<PublicCatalogData> {
    const categories = loadCategories()
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const products: PublicCatalogProduct[] = loadProducts()
      .filter((p) => p.isActive)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        materialDetails: p.materialDetails,
        categoryId: p.categoryId,
        retailPriceCents: p.retailPriceCents,
        stockQty: p.stockQty,
        minStockQty: p.minStockQty,
        images: p.images,
      }));

    return { categories, products };
  },

  async submitCatalogOrder(input: CatalogOrderSubmitInput): Promise<CreatedCatalogOrder> {
    if (input.items.length === 0) {
      throw new Error('Tu pedido está vacío.');
    }

    const partners = loadPartners().filter((p) => p.isActive);
    const settings = loadSettings();
    const seller =
      partners.find((p) => p.sellerSlug === input.sellerSlug) ??
      partners.find((p) => p.sellerSlug === settings.defaultSellerSlug) ??
      partners[0];

    if (!seller) {
      throw new Error('No hay vendedores configurados para recibir el pedido.');
    }

    const products = loadProducts();
    const orderItems: OrderItem[] = [];
    let totalCents = 0;

    for (const reqItem of input.items) {
      const product = products.find((p) => p.id === reqItem.productId && p.isActive);
      if (!product) {
        throw new Error('Uno de los accesorios seleccionados ya no está disponible.');
      }
      if (product.stockQty < reqItem.qty) {
        throw new Error(
          `Stock insuficiente para "${product.name}". Disponible: ${product.stockQty}.`,
        );
      }
      orderItems.push({
        id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productNameSnapshot: product.name,
        qty: reqItem.qty,
        unitPriceCents: product.retailPriceCents,
        unitCostCents: product.costCents,
      });
      totalCents += product.retailPriceCents * reqItem.qty;
    }

    const orderId = `ord-${Date.now()}`;
    const orderCode = `PED-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const now = new Date().toISOString();

    const newOrder: Order = {
      id: orderId,
      orderCode,
      source: 'catalog',
      sellerSlug: seller.sellerSlug,
      assignedProfileId: seller.id,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      deliveryMethod: input.deliveryMethod.trim(),
      deliveryAddress: input.deliveryAddress.trim(),
      paymentMethod: input.paymentMethod.trim(),
      notes: input.notes.trim(),
      status: 'pending',
      totalCents,
      items: orderItems,
      createdBy: null,
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const existingOrders = loadOrders();
    writeJson(STORAGE_KEYS.orders, [newOrder, ...existingOrders]);

    recordLocalActivity({
      actorId: seller.id,
      actorName: seller.fullName,
      actionType: 'catalog_order_created',
      summary: `Nuevo pedido ${orderCode} de ${newOrder.customerName} (${seller.fullName})`,
      entityType: 'order',
      entityId: orderId,
    });

    return {
      orderId,
      orderCode,
      totalCents,
      sellerSlug: seller.sellerSlug,
      sellerName: seller.fullName,
      whatsappNumber: seller.whatsappNumber,
    };
  },

  async getOrders(): Promise<Order[]> {
    return loadOrders().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async confirmOrder(orderId: string): Promise<Order> {
    const actor = getCurrentLocalActor();
    const orders = loadOrders();
    const orderIdx = orders.findIndex((o) => o.id === orderId);
    const currentOrder = orders[orderIdx];
    if (orderIdx === -1 || !currentOrder) {
      throw new Error('No se encontró el pedido.');
    }
    if (currentOrder.status !== 'pending') {
      throw new Error('Solo se pueden confirmar pedidos pendientes.');
    }

    const products = loadProducts();
    const nextProducts = [...products];

    // Validate all items before applying any stock deduction
    for (const item of currentOrder.items) {
      if (!item.productId) continue;
      const pIdx = nextProducts.findIndex((p) => p.id === item.productId);
      const prod = nextProducts[pIdx];
      if (!prod) {
        throw new Error(
          `El accesorio "${item.productNameSnapshot}" ya no existe en el inventario.`,
        );
      }
      if (prod.stockQty < item.qty) {
        throw new Error(
          `Stock insuficiente para "${prod.name}": hay ${prod.stockQty} u. y el pedido requiere ${item.qty}.`,
        );
      }
      nextProducts[pIdx] = {
        ...prod,
        stockQty: prod.stockQty - item.qty,
        updatedBy: actor?.id ?? prod.updatedBy,
        updatedAt: new Date().toISOString(),
      };
    }

    const now = new Date().toISOString();
    const updatedOrder: Order = {
      ...currentOrder,
      status: 'confirmed',
      confirmedBy: actor?.id ?? null,
      confirmedAt: now,
      updatedAt: now,
    };

    const nextOrders = [...orders];
    nextOrders[orderIdx] = updatedOrder;

    writeJson(STORAGE_KEYS.products, nextProducts);
    writeJson(STORAGE_KEYS.orders, nextOrders);

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'order_confirmed',
      summary: `Confirmó pedido ${updatedOrder.orderCode} de ${updatedOrder.customerName} (${formatMoney(updatedOrder.totalCents)})`,
      entityType: 'order',
      entityId: updatedOrder.id,
    });

    return updatedOrder;
  },

  async markOrderDelivered(orderId: string): Promise<Order> {
    const actor = getCurrentLocalActor();
    const orders = loadOrders();
    const orderIdx = orders.findIndex((o) => o.id === orderId);
    const currentOrder = orders[orderIdx];
    if (orderIdx === -1 || !currentOrder) {
      throw new Error('No se encontró el pedido.');
    }
    if (currentOrder.status !== 'confirmed') {
      throw new Error('Solo se pueden marcar como entregados pedidos confirmados.');
    }

    const updatedOrder: Order = {
      ...currentOrder,
      status: 'delivered',
      updatedAt: new Date().toISOString(),
    };
    const nextOrders = [...orders];
    nextOrders[orderIdx] = updatedOrder;
    writeJson(STORAGE_KEYS.orders, nextOrders);

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'order_delivered',
      summary: `Marcó ${updatedOrder.orderCode} como entregado a ${updatedOrder.customerName}`,
      entityType: 'order',
      entityId: updatedOrder.id,
    });

    return updatedOrder;
  },

  async cancelOrder(orderId: string, reason = ''): Promise<Order> {
    const actor = getCurrentLocalActor();
    const orders = loadOrders();
    const orderIdx = orders.findIndex((o) => o.id === orderId);
    const currentOrder = orders[orderIdx];
    if (orderIdx === -1 || !currentOrder) {
      throw new Error('No se encontró el pedido.');
    }
    if (currentOrder.status === 'cancelled') return currentOrder;

    let restoredStock = false;
    if (currentOrder.status === 'confirmed' || currentOrder.status === 'delivered') {
      restoredStock = true;
      const nextProducts = [...loadProducts()];
      for (const item of currentOrder.items) {
        if (!item.productId) continue;
        const pIdx = nextProducts.findIndex((p) => p.id === item.productId);
        const prod = nextProducts[pIdx];
        if (prod) {
          nextProducts[pIdx] = {
            ...prod,
            stockQty: prod.stockQty + item.qty,
            updatedBy: actor?.id ?? prod.updatedBy,
            updatedAt: new Date().toISOString(),
          };
        }
      }
      writeJson(STORAGE_KEYS.products, nextProducts);
    }

    const cleanReason = reason.trim();
    const nextNotes = cleanReason
      ? currentOrder.notes.trim()
        ? `${currentOrder.notes.trim()}\nCancelado: ${cleanReason}`
        : `Cancelado: ${cleanReason}`
      : currentOrder.notes;

    const updatedOrder: Order = {
      ...currentOrder,
      status: 'cancelled',
      notes: nextNotes,
      updatedAt: new Date().toISOString(),
    };
    const nextOrders = [...orders];
    nextOrders[orderIdx] = updatedOrder;
    writeJson(STORAGE_KEYS.orders, nextOrders);

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'order_cancelled',
      summary: restoredStock
        ? `Anuló ${updatedOrder.orderCode} y devolvió unidades al stock`
        : `Canceló el pedido pendiente ${updatedOrder.orderCode}`,
      entityType: 'order',
      entityId: updatedOrder.id,
    });

    return updatedOrder;
  },

  async createManualSale(input: ManualSaleSubmitInput): Promise<Order> {
    if (input.items.length === 0) {
      throw new Error('Agregá al menos un accesorio a la venta.');
    }

    const actor = getCurrentLocalActor();
    const partners = loadPartners();
    const seller = partners.find((p) => p.sellerSlug === input.sellerSlug) ?? actor;

    const nextProducts = [...loadProducts()];
    const orderItems: OrderItem[] = [];
    let totalCents = 0;
    const now = new Date().toISOString();

    for (const item of input.items) {
      const pIdx = nextProducts.findIndex((p) => p.id === item.productId);
      const prod = nextProducts[pIdx];
      if (!prod) {
        throw new Error('Uno de los accesorios seleccionados ya no existe.');
      }
      if (prod.stockQty < item.qty) {
        throw new Error(
          `Stock insuficiente para "${prod.name}": disponible ${prod.stockQty}, requerido ${item.qty}.`,
        );
      }

      nextProducts[pIdx] = {
        ...prod,
        stockQty: prod.stockQty - item.qty,
        updatedBy: actor?.id ?? prod.updatedBy,
        updatedAt: now,
      };

      orderItems.push({
        id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: prod.id,
        productNameSnapshot: prod.name,
        qty: item.qty,
        unitPriceCents: item.unitPriceCents,
        unitCostCents: prod.costCents,
      });

      totalCents += item.unitPriceCents * item.qty;
    }

    const orderId = `ord-${Date.now()}`;
    const orderCode = `VTA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    const newOrder: Order = {
      id: orderId,
      orderCode,
      source: 'manual',
      sellerSlug: seller?.sellerSlug ?? input.sellerSlug,
      assignedProfileId: seller?.id ?? null,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      deliveryMethod: input.deliveryMethod.trim(),
      deliveryAddress: '',
      paymentMethod: input.paymentMethod.trim(),
      notes: input.notes.trim(),
      status: 'confirmed',
      totalCents,
      items: orderItems,
      createdBy: actor?.id ?? null,
      confirmedBy: actor?.id ?? null,
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    writeJson(STORAGE_KEYS.products, nextProducts);
    writeJson(STORAGE_KEYS.orders, [newOrder, ...loadOrders()]);

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'manual_sale_created',
      summary: `Registró venta directa ${orderCode} para ${newOrder.customerName} (${formatMoney(totalCents)})`,
      entityType: 'order',
      entityId: orderId,
    });

    return newOrder;
  },

  async getExpenses(): Promise<Expense[]> {
    return loadExpenses().sort((a, b) => {
      const dateCmp = b.expenseDate.localeCompare(a.expenseDate);
      return dateCmp !== 0 ? dateCmp : b.createdAt.localeCompare(a.createdAt);
    });
  },

  async createExpense(input: ExpenseCreateInput): Promise<Expense> {
    const actor = getCurrentLocalActor();
    const created: Expense = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: input.category,
      description: input.description.trim(),
      amountCents: input.amountCents,
      expenseDate: input.expenseDate,
      createdBy: actor?.id ?? null,
      createdByName: actor?.fullName ?? 'Socio',
      createdAt: new Date().toISOString(),
    };

    writeJson(STORAGE_KEYS.expenses, [created, ...loadExpenses()]);

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'expense_created',
      summary: `Registró gasto (${EXPENSE_CATEGORY_LABELS[created.category]}): ${created.description} (${formatMoney(created.amountCents)})`,
      entityType: 'expense',
      entityId: created.id,
    });

    return created;
  },

  async deleteExpense(expenseId: string): Promise<void> {
    const actor = getCurrentLocalActor();
    const expenses = loadExpenses();
    const target = expenses.find((e) => e.id === expenseId);
    if (!target) return;

    writeJson(
      STORAGE_KEYS.expenses,
      expenses.filter((e) => e.id !== expenseId),
    );

    recordLocalActivity({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'Socio',
      actionType: 'expense_deleted',
      summary: `Eliminó gasto "${target.description}" (${formatMoney(target.amountCents)})`,
      entityType: 'expense',
      entityId: expenseId,
    });
  },

  async getPartnerNotes(): Promise<PartnerNote[]> {
    return loadNotes().sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  async createPartnerNote(message: string, isPinned = false): Promise<PartnerNote> {
    const actor = getCurrentLocalActor();
    const created: PartnerNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: actor?.id ?? null,
      authorName: actor?.fullName ?? 'Socio',
      message: message.trim(),
      isPinned,
      createdAt: new Date().toISOString(),
    };
    writeJson(STORAGE_KEYS.notes, [created, ...loadNotes()]);
    return created;
  },

  async togglePinPartnerNote(noteId: string, isPinned: boolean): Promise<PartnerNote> {
    const notes = loadNotes();
    const idx = notes.findIndex((n) => n.id === noteId);
    const current = notes[idx];
    if (idx === -1 || !current) {
      throw new Error('No se encontró la nota.');
    }
    const updated: PartnerNote = { ...current, isPinned };
    const next = [...notes];
    next[idx] = updated;
    writeJson(STORAGE_KEYS.notes, next);
    return updated;
  },

  async deletePartnerNote(noteId: string): Promise<void> {
    writeJson(
      STORAGE_KEYS.notes,
      loadNotes().filter((n) => n.id !== noteId),
    );
  },

  async getWholesaleAdminCode(): Promise<string> {
    return loadWholesaleCode();
  },

  async updateWholesaleAdminCode(accessCode: string): Promise<void> {
    window.localStorage.setItem(STORAGE_KEYS.wholesaleCode, accessCode.trim());
  },

  async uploadBrandLogo(file: File): Promise<string> {
    const compressed = await compressProductImage(file);
    return compressed.dataUrl;
  },

  async getWholesaleCatalog(accessCode: string): Promise<WholesaleCatalogData> {
    const settings = loadSettings();
    if (!settings.wholesaleEnabled) {
      throw new Error('La sección mayorista no está habilitada en este momento.');
    }

    const expected = loadWholesaleCode().trim().toUpperCase();
    if (expected.length > 0 && accessCode.trim().toUpperCase() !== expected) {
      throw new Error('Código de acceso mayorista incorrecto.');
    }

    const categories = loadCategories()
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const products: WholesaleCatalogProduct[] = loadProducts()
      .filter((p) => p.isActive)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        materialDetails: p.materialDetails,
        categoryId: p.categoryId,
        retailPriceCents: p.retailPriceCents,
        wholesalePriceCents: p.wholesalePriceCents,
        wholesaleMinQty: p.wholesaleMinQty,
        stockQty: p.stockQty,
        minStockQty: p.minStockQty,
        images: p.images,
      }));

    return { categories, products };
  },

  async submitWholesaleOrder(
    input: CatalogOrderSubmitInput & { accessCode: string },
  ): Promise<CreatedCatalogOrder> {
    if (input.items.length === 0) {
      throw new Error('Tu pedido mayorista está vacío.');
    }

    const settings = loadSettings();
    if (!settings.wholesaleEnabled) {
      throw new Error('La sección mayorista no está habilitada.');
    }

    const expected = loadWholesaleCode().trim().toUpperCase();
    if (expected.length > 0 && input.accessCode.trim().toUpperCase() !== expected) {
      throw new Error('Código de acceso mayorista inválido.');
    }

    const partners = loadPartners().filter((p) => p.isActive);
    const seller =
      partners.find((p) => p.sellerSlug === input.sellerSlug) ??
      partners.find((p) => p.sellerSlug === settings.defaultSellerSlug) ??
      partners[0];

    if (!seller) {
      throw new Error('No hay vendedores configurados para recibir el pedido.');
    }

    const products = loadProducts();
    const orderItems: OrderItem[] = [];
    let totalCents = 0;

    for (const reqItem of input.items) {
      const product = products.find((p) => p.id === reqItem.productId && p.isActive);
      if (!product) {
        throw new Error('Uno de los accesorios seleccionados ya no está disponible.');
      }
      if (product.stockQty < reqItem.qty) {
        throw new Error(
          `Stock insuficiente para "${product.name}". Disponible: ${product.stockQty}.`,
        );
      }

      const { unitPriceCents } = resolveEffectiveUnitPrice(product, reqItem.qty, true);
      orderItems.push({
        id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productNameSnapshot: product.name,
        qty: reqItem.qty,
        unitPriceCents,
        unitCostCents: product.costCents,
      });
      totalCents += unitPriceCents * reqItem.qty;
    }

    if (totalCents < settings.wholesaleMinOrderCents) {
      throw new Error(
        `El pedido no alcanza el mínimo mayorista de ${formatMoney(settings.wholesaleMinOrderCents)}.`,
      );
    }

    const orderId = `ord-${Date.now()}`;
    const orderCode = `MAY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const now = new Date().toISOString();

    const newOrder: Order = {
      id: orderId,
      orderCode,
      source: 'wholesale',
      sellerSlug: seller.sellerSlug,
      assignedProfileId: seller.id,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      deliveryMethod: input.deliveryMethod.trim(),
      deliveryAddress: input.deliveryAddress.trim(),
      paymentMethod: input.paymentMethod.trim(),
      notes: input.notes.trim(),
      status: 'pending',
      totalCents,
      items: orderItems,
      createdBy: null,
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    writeJson(STORAGE_KEYS.orders, [newOrder, ...loadOrders()]);

    recordLocalActivity({
      actorId: seller.id,
      actorName: seller.fullName,
      actionType: 'wholesale_order_created',
      summary: `Nuevo pedido mayorista ${orderCode} de ${newOrder.customerName} (${seller.fullName})`,
      entityType: 'order',
      entityId: orderId,
    });

    return {
      orderId,
      orderCode,
      totalCents,
      sellerSlug: seller.sellerSlug,
      sellerName: seller.fullName,
      whatsappNumber: seller.whatsappNumber,
    };
  },
};
