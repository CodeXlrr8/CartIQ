"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { addDaysToISO, getCountdownStatus, toLocalISODate } from "./dates";
import { withinReturnWindow } from "./guard/arbitrage";
import { deriveNotifications } from "./notifications";
import { createSeedBundle } from "./seed";
import type {
  AppNotification,
  GuardWatch,
  Order,
  PriceAlert,
  PriceHistoryByProduct,
  Product,
  ReviewsByProduct,
  SampleReceipt,
  Store,
  StoreOffersByProduct,
} from "./types";

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const STORE_STORAGE_KEY = "cartiq-vault-v1";
export const STORE_VERSION = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidOrder(order: unknown): order is Order {
  if (!isRecord(order)) return false;
  if (typeof order.id !== "string" || !order.id) return false;
  if (typeof order.store !== "string" || !order.store) return false;
  if (typeof order.orderNo !== "string") return false;
  if (typeof order.orderDate !== "string") return false;
  if (!Array.isArray(order.items)) return false;
  for (const item of order.items) {
    if (!isRecord(item)) return false;
    if (typeof item.name !== "string") return false;
    if (typeof item.qty !== "number" || !Number.isFinite(item.qty)) return false;
    if (typeof item.unitPrice !== "number" || !Number.isFinite(item.unitPrice)) {
      return false;
    }
  }
  if (typeof order.total !== "number" || !Number.isFinite(order.total)) {
    return false;
  }
  if (typeof order.category !== "string" || !order.category) return false;
  if (
    typeof order.returnWindowDays !== "number" ||
    !Number.isFinite(order.returnWindowDays)
  ) {
    return false;
  }
  if (
    order.returnDeadline !== null &&
    order.returnDeadline !== undefined &&
    typeof order.returnDeadline !== "string"
  ) {
    return false;
  }
  return true;
}

function isValidPriceAlert(alert: unknown): alert is PriceAlert {
  if (!isRecord(alert)) return false;
  return (
    typeof alert.id === "string" &&
    typeof alert.productId === "string" &&
    typeof alert.variantId === "string" &&
    typeof alert.targetPrice === "number" &&
    Number.isFinite(alert.targetPrice) &&
    typeof alert.createdAt === "string"
  );
}

function isValidGuardWatch(watch: unknown): watch is GuardWatch {
  if (!isRecord(watch)) return false;
  return (
    typeof watch.orderId === "string" &&
    typeof watch.itemIndex === "number" &&
    Number.isFinite(watch.itemIndex) &&
    typeof watch.paidPrice === "number" &&
    Number.isFinite(watch.paidPrice) &&
    typeof watch.monitorUntil === "string" &&
    typeof watch.livePrice === "number" &&
    Number.isFinite(watch.livePrice)
  );
}

type PersistedDefaults = Pick<
  CartIQState,
  | "orders"
  | "priceAlerts"
  | "guardWatches"
  | "readNotificationIds"
  | "avoidedOverpaySavings"
  | "sidebarCollapsed"
>;

function sanitizeArrayField<T>(
  rawValue: unknown,
  validator: (item: unknown) => item is T,
  fallback: T[]
): T[] | undefined {
  if (rawValue === undefined) return undefined;
  if (!Array.isArray(rawValue)) return fallback;
  const valid = rawValue.filter(validator);
  if (rawValue.length > 0 && valid.length === 0) return fallback;
  return valid;
}

/**
 * Sanitizes persisted store fields, preserving valid user data and resetting
 * corrupted or incompatible slices back to safe defaults.
 */
export function sanitizePersistedState(
  persisted: unknown,
  defaults: PersistedDefaults
): Partial<CartIQState> {
  if (!isRecord(persisted)) return {};
  const next: Partial<CartIQState> = {};

  if (persisted.dataMode === "live" || persisted.dataMode === "demo") {
    next.dataMode = persisted.dataMode;
  }

  const orders = sanitizeArrayField(
    persisted.orders,
    isValidOrder,
    defaults.orders
  );
  if (orders !== undefined) next.orders = orders;

  const priceAlerts = sanitizeArrayField(
    persisted.priceAlerts,
    isValidPriceAlert,
    defaults.priceAlerts
  );
  if (priceAlerts !== undefined) next.priceAlerts = priceAlerts;

  const guardWatches = sanitizeArrayField(
    persisted.guardWatches,
    isValidGuardWatch,
    defaults.guardWatches
  );
  if (guardWatches !== undefined) next.guardWatches = guardWatches;

  if (persisted.readNotificationIds !== undefined) {
    next.readNotificationIds = Array.isArray(persisted.readNotificationIds)
      ? persisted.readNotificationIds.filter(
          (id): id is string => typeof id === "string"
        )
      : defaults.readNotificationIds;
  }

  if (persisted.avoidedOverpaySavings !== undefined) {
    next.avoidedOverpaySavings =
      typeof persisted.avoidedOverpaySavings === "number" &&
      Number.isFinite(persisted.avoidedOverpaySavings) &&
      persisted.avoidedOverpaySavings >= 0
        ? persisted.avoidedOverpaySavings
        : defaults.avoidedOverpaySavings;
  }

  if (persisted.sidebarCollapsed !== undefined) {
    next.sidebarCollapsed =
      typeof persisted.sidebarCollapsed === "boolean"
        ? persisted.sidebarCollapsed
        : defaults.sidebarCollapsed;
  }

  return next;
}

/**
 * Migrates stored Zustand state across versions and resets incompatible
 * or corrupted payloads without touching unrelated localStorage entries.
 */
export function migrateCartIQState(
  persistedState: unknown,
  version: number
): Partial<CartIQState> {
  const fresh = createSeedBundle(new Date());
  const defaults: PersistedDefaults = {
    orders: fresh.orders,
    priceAlerts: fresh.priceAlerts,
    guardWatches: fresh.guardWatches,
    readNotificationIds: [],
    avoidedOverpaySavings: fresh.avoidedOverpaySavings,
    sidebarCollapsed: false,
  };

  if (version > STORE_VERSION || !isRecord(persistedState)) {
    return defaults;
  }

  return {
    ...defaults,
    ...sanitizePersistedState(persistedState, defaults),
  };
}

/**
 * Wraps localStorage access so corrupted JSON only removes the store key
 * (never unrelated localStorage entries) and storage errors never crash.
 */
export function createSafeStorage(rawStorage?: StateStorage): StateStorage {
  const getTarget = (): StateStorage => {
    if (rawStorage) return rawStorage;
    try {
      return typeof window !== "undefined" ? window.localStorage : noopStorage;
    } catch {
      return noopStorage;
    }
  };

  return {
    getItem: (name) => {
      const storage = getTarget();
      try {
        const raw = storage.getItem(name);
        if (raw === null) return null;
        if (typeof raw !== "string") {
          try {
            storage.removeItem(name);
          } catch {}
          return null;
        }
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) {
          try {
            storage.removeItem(name);
          } catch {}
          return null;
        }
        return raw;
      } catch {
        try {
          storage.removeItem(name);
        } catch {}
        return null;
      }
    },
    setItem: (name, value) => {
      try {
        getTarget().setItem(name, value);
      } catch {}
    },
    removeItem: (name) => {
      try {
        getTarget().removeItem(name);
      } catch {}
    },
  };
}

export interface CartIQState {
  dataMode?: "demo" | "live";
  setDataMode: (mode: "demo" | "live") => void;
  catalogUpdatedAt: string;
  // Catalog & seed data
  products: Product[];
  priceHistory: PriceHistoryByProduct;
  storeOffers: StoreOffersByProduct;
  reviews: ReviewsByProduct;
  receiptSamples: SampleReceipt[];

  // Persisted user/demo vault state
  orders: Order[];
  priceAlerts: PriceAlert[];
  guardWatches: GuardWatch[];
  readNotificationIds: string[];
  avoidedOverpaySavings: number;
  sidebarCollapsed: boolean;

  // First-run & tour state (remembered in localStorage)
  welcomeShown: boolean;
  tourCompleted: boolean;

  // Ephemeral UI state
  searchQuery: string;
  receiptDrawerOpen: boolean;
  highlightedOrderId: string | null;
  hydrated: boolean;

  // Actions
  markHydrated: () => void;
  setSearchQuery: (query: string) => void;
  setHighlightedOrderId: (id: string | null) => void;
  openReceiptDrawer: () => void;
  closeReceiptDrawer: () => void;
  toggleSidebar: () => void;

  addOrder: (order: Order) => void;
  updateOrderSerial: (orderId: string, serial: string) => void;
  markRefundCredited: (orderId: string) => void;

  addPriceAlert: (input: {
    productId: string;
    variantId: string;
    targetPrice: number;
    seller?: string;
    store?: Store;
  }) => PriceAlert;
  removePriceAlert: (alertId: string) => void;
  simulateAlertHit: (alertId: string) => void;

  simulatePriceDrop: (orderId?: string, itemIndex?: number) => number;
  dismissGuardWatch: (orderId: string, itemIndex: number) => void;
  claimArbitrageSavings: (orderId: string, itemIndex: number) => void;
  addAvoidedOverpay: (amount: number) => void;

  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  resetDemoData: () => void;
}

const initialSeed = createSeedBundle(new Date());

export const useCartIQStore = create<CartIQState>()(
  persist(
    (set, get) => ({
      setDataMode: (dataMode) => set({dataMode}),
      catalogUpdatedAt: new Date().toISOString(),
      products: initialSeed.products,
      priceHistory: initialSeed.priceHistory,
      storeOffers: initialSeed.storeOffers,
      reviews: initialSeed.reviews,
      receiptSamples: initialSeed.receiptSamples,

      orders: initialSeed.orders,
      priceAlerts: initialSeed.priceAlerts,
      guardWatches: initialSeed.guardWatches,
      readNotificationIds: [],
      avoidedOverpaySavings: initialSeed.avoidedOverpaySavings,
      sidebarCollapsed: false,

      // First-run & tour state (remembered in localStorage)
      welcomeShown: false,
      tourCompleted: false,

      searchQuery: "",
      receiptDrawerOpen: false,
      highlightedOrderId: null,
      hydrated: false,

      markHydrated: () => set({ hydrated: true }),
      setSearchQuery: (query) => set({ searchQuery: query }),
      setHighlightedOrderId: (id) => set({ highlightedOrderId: id }),
      openReceiptDrawer: () => set({ receiptDrawerOpen: true }),
      closeReceiptDrawer: () => set({ receiptDrawerOpen: false }),
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      setWelcomeShown: (shown: boolean) => set({ welcomeShown: shown }),
      setTourCompleted: () => set({ tourCompleted: true }),
      resetTourAndWelcome: () => set({ welcomeShown: false, tourCompleted: false }),

      addOrder: (order) =>
        set((state) => {
          const nextOrders = [order, ...state.orders];
          const nextWatches = [...state.guardWatches];
          if (order.returnWindowDays > 0 && order.items[0]) {
            const item = order.items[0];
            nextWatches.unshift({
              orderId: order.id,
              itemIndex: 0,
              paidPrice: item.unitPrice,
              monitorUntil: addDaysToISO(order.orderDate, 10),
              livePrice: item.unitPrice,
              lastChecked: toLocalISODate(new Date()),
            });
          }
          return { orders: nextOrders, guardWatches: nextWatches };
        }),

      updateOrderSerial: (orderId, serial) =>
        set((state) => ({
          orders: state.orders.map((order) => {
            if (order.id !== orderId || !order.warranty) return order;
            return {
              ...order,
              warranty: { ...order.warranty, serial: serial.trim() },
            };
          }),
        })),

      markRefundCredited: (orderId) =>
        set((state) => {
          const today = toLocalISODate(new Date());
          return {
            orders: state.orders.map((order) => {
              if (order.id !== orderId || !order.refund) return order;
              return {
                ...order,
                refund: {
                  ...order.refund,
                  status: "credited",
                  creditedOn: today,
                },
              };
            }),
          };
        }),

      addPriceAlert: (input) => {
        const alert: PriceAlert = {
          id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: input.productId,
          variantId: input.variantId,
          targetPrice: Math.round(input.targetPrice),
          store: input.store,
          seller: input.seller,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ priceAlerts: [alert, ...state.priceAlerts] }));
        return alert;
      },

      removePriceAlert: (alertId) =>
        set((state) => ({
          priceAlerts: state.priceAlerts.filter((a) => a.id !== alertId),
        })),

      simulateAlertHit: (alertId) =>
        set((state) => {
          const target = state.priceAlerts.find((a) => a.id === alertId);
          if (!target) return state;

          const offers = state.storeOffers[target.productId] ?? [];
          const updatedOffers = offers.map((offer) => {
            if (
              offer.variantId === target.variantId &&
              (!target.store || offer.store === target.store)
            ) {
              return {
                ...offer,
                price: Math.min(offer.price, target.targetPrice),
                inStock: true,
              };
            }
            return offer;
          });

          const savingsDelta = 500;
          return {
            storeOffers: {
              ...state.storeOffers,
              [target.productId]: updatedOffers,
            },
            priceAlerts: state.priceAlerts.map((a) =>
              a.id === alertId
                ? { ...a, triggeredAt: new Date().toISOString() }
                : a
            ),
            avoidedOverpaySavings: state.avoidedOverpaySavings + savingsDelta,
          };
        }),

      simulatePriceDrop: (orderId, itemIndex) => {
        const state = get();
        const todayIso = toLocalISODate(new Date());
        const now = new Date();
        let droppedCount = 0;

        const nextWatches = state.guardWatches.map((watch, idx) => {
          if (orderId && watch.orderId !== orderId) return watch;
          if (itemIndex !== undefined && watch.itemIndex !== itemIndex) return watch;
          if (watch.dismissed || watch.paidPrice <= 0) return watch;

          const order = state.orders.find((o) => o.id === watch.orderId);
          if (!order) return watch;

          const withinReturn = withinReturnWindow(order.returnDeadline, now);
          const withinMonitor = todayIso <= watch.monitorUntil;
          if (!withinReturn || !withinMonitor) return watch;

          // Skip already dropped if simulating globally and there's another waiting
          if (!orderId && watch.livePrice < watch.paidPrice) return watch;

          // Deterministic 8% to 11% price drop
          const pct = 0.08 + (idx % 4) * 0.01;
          const basis = Math.min(watch.livePrice, watch.paidPrice);
          const nextPrice = Math.max(0, Math.floor(basis * (1 - pct) * 100) / 100);
          droppedCount += 1;
          return {
            ...watch,
            livePrice: nextPrice,
            lastChecked: now.toISOString(),
          };
        });

        if (droppedCount > 0) {
          set({ guardWatches: nextWatches });
        }
        return droppedCount;
      },

      dismissGuardWatch: (orderId, itemIndex) =>
        set((state) => ({
          guardWatches: state.guardWatches.map((w) =>
            w.orderId === orderId && w.itemIndex === itemIndex
              ? { ...w, dismissed: true }
              : w
          ),
        })),

      claimArbitrageSavings: (orderId, itemIndex) =>
        set((state) => ({
          guardWatches: state.guardWatches.map((w) => {
            if (w.orderId !== orderId || w.itemIndex !== itemIndex) return w;
            const saved = Math.max(0, w.paidPrice - w.livePrice);
            return {
              ...w,
              claimedSavings: (w.claimedSavings ?? 0) + saved,
            };
          }),
        })),

      addAvoidedOverpay: (amount) =>
        set((state) => ({
          avoidedOverpaySavings:
            state.avoidedOverpaySavings + Math.max(0, Math.round(amount)),
        })),

      markNotificationRead: (id) =>
        set((state) => ({
          readNotificationIds: state.readNotificationIds.includes(id)
            ? state.readNotificationIds
            : [...state.readNotificationIds, id],
        })),

      markAllNotificationsRead: () =>
        set((state) => {
          const allIds = selectNotifications(state).map((n) => n.id);
          return {
            readNotificationIds: Array.from(
              new Set([...state.readNotificationIds, ...allIds])
            ),
          };
        }),

      resetDemoData: () => {
        const fresh = createSeedBundle(new Date());
        set({
          catalogUpdatedAt: new Date().toISOString(),
          products: fresh.products,
          priceHistory: fresh.priceHistory,
          storeOffers: fresh.storeOffers,
          reviews: fresh.reviews,
          receiptSamples: fresh.receiptSamples,
          orders: fresh.orders,
          priceAlerts: fresh.priceAlerts,
          guardWatches: fresh.guardWatches,
          readNotificationIds: [],
          avoidedOverpaySavings: fresh.avoidedOverpaySavings,
          searchQuery: "",
          highlightedOrderId: null,
          welcomeShown: false,
          tourCompleted: false,
        });
      },
    }),
    {
      name: STORE_STORAGE_KEY,
      version: STORE_VERSION,
      storage: createJSONStorage(() => createSafeStorage()),
      partialize: (state) => ({
        dataMode: state.dataMode,
        orders: state.orders,
        priceAlerts: state.priceAlerts,
        guardWatches: state.guardWatches,
        readNotificationIds: state.readNotificationIds,
        avoidedOverpaySavings: state.avoidedOverpaySavings,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
      migrate: (persistedState, version) =>
        migrateCartIQState(persistedState, version),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...sanitizePersistedState(persistedState, currentState),
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.markHydrated();
        } else {
          queueMicrotask(() => {
            useCartIQStore.getState().markHydrated();
          });
        }
      },
    }
  )
);

// Selectors
export function selectNotifications(
  state: Pick<
    CartIQState,
    | "orders"
    | "guardWatches"
    | "priceAlerts"
    | "products"
    | "storeOffers"
    | "readNotificationIds"
  >,
  anchorDate: Date = new Date()
): AppNotification[] {
  return deriveNotifications(
    {
      orders: state.orders,
      guardWatches: state.guardWatches,
      priceAlerts: state.priceAlerts,
      products: state.products,
      storeOffers: state.storeOffers,
      readNotificationIds: state.readNotificationIds,
    },
    anchorDate
  );
}

export function selectUnreadNotificationCount(
  state: Pick<
    CartIQState,
    | "orders"
    | "guardWatches"
    | "priceAlerts"
    | "products"
    | "storeOffers"
    | "readNotificationIds"
  >,
  anchorDate: Date = new Date()
): number {
  return selectNotifications(state, anchorDate).filter((n) => !n.read).length;
}

export function selectTotalSavedViaCartIQ(
  state: Pick<CartIQState, "avoidedOverpaySavings" | "guardWatches">
): number {
  const claimedFromWatches = state.guardWatches.reduce(
    (sum, w) => sum + (w.claimedSavings ?? 0),
    0
  );
  const potentialLiveArbitrage = state.guardWatches.reduce((sum, w) => {
    if (w.dismissed || w.claimedSavings) return sum;
    return sum + Math.max(0, w.paidPrice - w.livePrice);
  }, 0);
  return state.avoidedOverpaySavings + claimedFromWatches + potentialLiveArbitrage;
}

export function selectActiveReturnOrders(
  state: Pick<CartIQState, "orders">,
  anchorDate: Date = new Date()
): Order[] {
  return state.orders.filter((order) => {
    if (!order.returnDeadline) return false;
    if (order.refund?.status === "pending" || order.refund?.status === "credited") {
      return false;
    }
    return getCountdownStatus(order.returnDeadline, anchorDate).hoursLeft > 0;
  });
}

export function selectPendingRefunds(
  state: Pick<CartIQState, "orders">
): Order[] {
  return state.orders.filter((o) => o.refund?.status === "pending");
}

export function selectWarrantyOrders(
  state: Pick<CartIQState, "orders">
): Order[] {
  return state.orders.filter((o) => Boolean(o.warranty));
}
