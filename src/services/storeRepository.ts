import type {
  ActivityLog,
  AuthSession,
  Category,
  CreatedCatalogOrder,
  Expense,
  ExpenseCategory,
  Order,
  PartnerNote,
  PartnerProfile,
  Product,
  ProductImage,
  PublicCatalogProduct,
  StoreSettings,
  WholesaleCatalogProduct,
} from '../shared/types/domain';

export interface PartnerUpdateInput {
  fullName: string;
  sellerSlug: string;
  whatsappNumber: string;
  isActive: boolean;
}

export interface ProductSaveInput {
  sku: string | null;
  name: string;
  description: string;
  materialDetails: string;
  categoryId: string | null;
  costCents: number;
  retailPriceCents: number;
  wholesalePriceCents: number | null;
  wholesaleMinQty: number | null;
  stockQty: number;
  minStockQty: number;
  isActive: boolean;
}

export interface PublicCatalogMeta {
  sellers: PartnerProfile[];
  settings: StoreSettings;
}

export interface PublicCatalogData {
  categories: Category[];
  products: PublicCatalogProduct[];
}

export interface WholesaleCatalogData {
  categories: Category[];
  products: WholesaleCatalogProduct[];
}

export interface CatalogOrderSubmitInput {
  sellerSlug: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: string;
  deliveryAddress: string;
  paymentMethod: string;
  notes: string;
  items: Array<{ productId: string; qty: number }>;
}

export interface ManualSaleSubmitInput {
  sellerSlug: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: string;
  paymentMethod: string;
  notes: string;
  items: Array<{ productId: string; qty: number; unitPriceCents: number }>;
}

export interface ExpenseCreateInput {
  category: ExpenseCategory;
  description: string;
  amountCents: number;
  expenseDate: string;
}

export interface StoreRepository {
  readonly mode: 'supabase' | 'local';
  getPublicCatalogMeta(): Promise<PublicCatalogMeta>;
  getSession(): Promise<AuthSession | null>;
  signInWithPassword(email: string, password: string): Promise<AuthSession>;
  signInLocalPartner(sellerSlug: string, accessPin: string): Promise<AuthSession>;
  updateLocalAccessPin(nextPin: string): Promise<void>;
  signOut(): Promise<void>;
  getPartners(): Promise<PartnerProfile[]>;
  updatePartner(partnerId: string, patch: PartnerUpdateInput): Promise<PartnerProfile>;
  getStoreSettings(): Promise<StoreSettings>;
  updateStoreSettings(patch: StoreSettings): Promise<StoreSettings>;

  // Block 2 — Inventory, Categories, Product Images & Activity Logs
  getCategories(): Promise<Category[]>;
  createCategory(name: string): Promise<Category>;
  getAdminProducts(): Promise<Product[]>;
  saveProduct(input: ProductSaveInput, existingId?: string): Promise<Product>;
  adjustProductStock(productId: string, delta: number, reason?: string): Promise<Product>;
  deleteProduct(productId: string): Promise<void>;
  uploadProductImage(productId: string, file: File): Promise<ProductImage>;
  deleteProductImage(image: ProductImage): Promise<void>;
  getRecentActivity(limit?: number): Promise<ActivityLog[]>;

  // Block 3 — Public Storefront & WhatsApp Order Creation
  getPublicCatalog(): Promise<PublicCatalogData>;
  submitCatalogOrder(input: CatalogOrderSubmitInput): Promise<CreatedCatalogOrder>;

  // Block 4 — Orders, Manual Sales, Expenses & Partner Coordination
  getOrders(): Promise<Order[]>;
  confirmOrder(orderId: string): Promise<Order>;
  markOrderDelivered(orderId: string): Promise<Order>;
  cancelOrder(orderId: string, reason?: string): Promise<Order>;
  createManualSale(input: ManualSaleSubmitInput): Promise<Order>;
  getExpenses(): Promise<Expense[]>;
  createExpense(input: ExpenseCreateInput): Promise<Expense>;
  deleteExpense(expenseId: string): Promise<void>;
  getPartnerNotes(): Promise<PartnerNote[]>;
  createPartnerNote(message: string, isPinned?: boolean): Promise<PartnerNote>;
  togglePinPartnerNote(noteId: string, isPinned: boolean): Promise<PartnerNote>;
  deletePartnerNote(noteId: string): Promise<void>;

  // Block 6 — Wholesale Section & Brand Visual Identity
  getWholesaleAdminCode(): Promise<string>;
  updateWholesaleAdminCode(accessCode: string): Promise<void>;
  uploadBrandLogo(file: File): Promise<string>;
  getWholesaleCatalog(accessCode: string): Promise<WholesaleCatalogData>;
  submitWholesaleOrder(
    input: CatalogOrderSubmitInput & { accessCode: string },
  ): Promise<CreatedCatalogOrder>;
}
