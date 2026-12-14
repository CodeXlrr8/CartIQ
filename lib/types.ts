export type Store =
  | "Amazon India"
  | "Flipkart"
  | "Croma"
  | "Reliance Digital"
  | "Myntra"
  | "Blinkit"
  | "Swiggy Instamart"
  | "Zepto"
  | "Netflix"
  | "Spotify"
  | "Other";

export type Category =
  | "Electronics"
  | "Fashion"
  | "Groceries"
  | "Subscriptions"
  | "Home"
  | "Other";

export interface Variant {
  id: string;
  label: string;
  attrs: Record<string, string>;
  mrp: number;
}

export interface Product {
  id: string;
  title: string;
  brand: string;
  category: Category;
  image: string;
  urlPatterns: string[];
  variants: Variant[];
}

export interface PricePoint {
  date: string;
  price: number;
  mrp: number;
  inStock: boolean;
}

export interface BankOffer {
  label: string;
  type: "flat" | "percent";
  value: number;
  cap?: number;
}

export interface StoreOffer {
  store: Store;
  variantId: string;
  price: number;
  comparisonPrice?: number;
  mrp: number | null;
  deliveryFee: number;
  platformFee: number;
  bankOffers: BankOffer[];
  seller?: string;
  link?: string;
  listingTitle?: string;
  rating?: number;
  sellerRating: number | null;
  ratingCount: number;
  inStock: boolean | null;
}

export interface Review {
  id: string;
  rating: number;
  text: string;
  date: string;
  verifiedPurchase: boolean;
  reviewer: string;
}

export interface OrderItem {
  name: string;
  variant?: string;
  sku?: string;
  qty: number;
  unitPrice: number;
  productId?: string;
  variantId?: string;
}

export interface OrderRefund {
  status: "none" | "pending" | "credited";
  amount: number;
  initiatedOn?: string;
  expectedBy?: string;
  creditedOn?: string;
}

export interface OrderWarranty {
  months: number;
  serial?: string;
  startsOn: string;
  expiresOn: string;
}

export interface OrderRecurring {
  cadence: "monthly" | "yearly";
}

export interface Order {
  id: string;
  store: Store;
  orderNo: string;
  orderDate: string;
  items: OrderItem[];
  total: number;
  category: Category;
  returnWindowDays: number;
  returnDeadline: string | null;
  refund?: OrderRefund;
  warranty?: OrderWarranty;
  recurring?: OrderRecurring;
  source: "seed" | "upload" | "paste";
  invoiceText?: string;
}

export interface PriceAlert {
  id: string;
  productId: string;
  variantId: string;
  targetPrice: number;
  seller?: string;
  store?: Store;
  createdAt: string;
  triggeredAt?: string;
  acted?: boolean;
}

export interface GuardWatch {
  orderId: string;
  itemIndex: number;
  paidPrice: number;
  monitorUntil: string;
  livePrice: number;
  lastChecked: string;
  dismissed?: boolean;
  claimedSavings?: number;
}

export interface AppNotification {
  id: string;
  kind:
    | "return-closing"
    | "price-drop"
    | "refund-overdue"
    | "warranty-expiring"
    | "target-hit"
    | "leak";
  title: string;
  body: string;
  severity: "info" | "warn" | "critical";
  createdAt: string;
  read: boolean;
  href: string;
}

export type PriceHistoryByProduct = Record<
  string,
  Record<string, Partial<Record<Store, PricePoint[]>>>
>;

export type StoreOffersByProduct = Record<string, StoreOffer[]>;
export type ReviewsByProduct = Record<string, Review[]>;

export interface SampleReceipt {
  id: string;
  label: string;
  store: Store;
  text: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: "default" | "success" | "warn" | "error";
}
