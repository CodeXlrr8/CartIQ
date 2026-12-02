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

export interface CartIQState {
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
        });
      },
    }),
    {
      name: "cartiq-vault-v1",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : noopStorage
      ),
      partialize: (state) => ({
        orders: state.orders,
        priceAlerts: state.priceAlerts,
        guardWatches: state.guardWatches,
        readNotificationIds: state.readNotificationIds,
        avoidedOverpaySavings: state.avoidedOverpaySavings,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
      onRehydrateStorage: () => (state) => {
        state?.markHydrated();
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
