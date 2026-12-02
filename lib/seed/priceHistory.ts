import { daysAgoISO } from "@/lib/dates";
import { hashString, mulberry32, randInt } from "@/lib/prng";
import type {
  BankOffer,
  PriceHistoryByProduct,
  PricePoint,
  Store,
  StoreOffer,
  StoreOffersByProduct,
} from "@/lib/types";
import { SEED_PRODUCTS } from "./products";

interface VariantProfile {
  basePrice: number;
  genuineLow: number;
  todayPrice: number;
  stores: Store[];
  hasFakeHike?: boolean;
  oosRange?: [number, number]; // inclusive day indices [0..179] where ALL stores are OOS
  recentDropStart?: number; // e.g., day 177 for post-buy arbitrage sync
  preDropPrice?: number;
}

const VARIANT_PROFILES: Record<string, VariantProfile> = {
  "s24fe-128-graphite": {
    basePrice: 44999,
    genuineLow: 40999,
    todayPrice: 44499,
    stores: ["Amazon India", "Flipkart", "Croma", "Reliance Digital"],
    hasFakeHike: true,
  },
  "s24fe-256-blue": {
    basePrice: 52999,
    genuineLow: 47999,
    todayPrice: 47999,
    stores: ["Amazon India", "Flipkart", "Croma", "Reliance Digital"],
    oosRange: [95, 103], // 9 days completely out of stock across stores
    recentDropStart: 175,
    preDropPrice: 51999,
  },
  "ip15-128-black": {
    basePrice: 64999,
    genuineLow: 57999,
    todayPrice: 63499,
    stores: ["Amazon India", "Flipkart", "Croma", "Reliance Digital"],
  },
  "ip15-256-blue": {
    basePrice: 74999,
    genuineLow: 67499,
    todayPrice: 68499,
    stores: ["Amazon India", "Flipkart", "Croma"],
    oosRange: [128, 132],
  },
  "xm5-black": {
    basePrice: 28990,
    genuineLow: 23990,
    todayPrice: 24490,
    stores: ["Amazon India", "Flipkart", "Croma", "Reliance Digital"],
    recentDropStart: 177,
    preDropPrice: 26990, // matches seeded Flipkart order paid 4d ago
  },
  "xm5-silver": {
    basePrice: 29490,
    genuineLow: 24990,
    todayPrice: 26490,
    stores: ["Amazon India", "Flipkart", "Croma"],
    oosRange: [138, 141],
  },
  "boat141-black": {
    basePrice: 1599,
    genuineLow: 1199,
    todayPrice: 1499,
    stores: ["Amazon India", "Flipkart", "Croma"],
    hasFakeHike: true,
  },
  "boat141-cyan": {
    basePrice: 1649,
    genuineLow: 1249,
    todayPrice: 1549,
    stores: ["Amazon India", "Flipkart", "Croma"],
    hasFakeHike: true,
  },
  "nike-uk8": {
    basePrice: 2995,
    genuineLow: 2395,
    todayPrice: 2495,
    stores: ["Amazon India", "Flipkart", "Myntra"],
  },
  "nike-uk9": {
    basePrice: 3095,
    genuineLow: 2495,
    todayPrice: 2695,
    stores: ["Amazon India", "Flipkart", "Myntra"],
    oosRange: [48, 52],
  },
  "nike-uk10": {
    basePrice: 3195,
    genuineLow: 2495,
    todayPrice: 2995,
    stores: ["Amazon India", "Flipkart", "Myntra"],
  },
  "philips-4l": {
    basePrice: 7799,
    genuineLow: 6799,
    todayPrice: 6999,
    stores: ["Amazon India", "Flipkart", "Croma", "Reliance Digital"],
  },
  "philips-4l-steel": {
    basePrice: 8299,
    genuineLow: 7199,
    todayPrice: 7499,
    stores: ["Amazon India", "Flipkart", "Croma"],
  },
  "amul-6pack": {
    basePrice: 402,
    genuineLow: 384,
    todayPrice: 396,
    stores: ["Blinkit", "Swiggy Instamart", "Zepto"],
  },
  "amul-2pack": {
    basePrice: 135,
    genuineLow: 128,
    todayPrice: 132,
    stores: ["Blinkit", "Swiggy Instamart", "Zepto"],
  },
};

const STORE_MULTIPLIER: Record<Store, number> = {
  "Amazon India": 1.0,
  Flipkart: 1.012,
  Croma: 1.028,
  "Reliance Digital": 1.036,
  Myntra: 1.008,
  Blinkit: 1.0,
  "Swiggy Instamart": 1.015,
  Zepto: 0.995,
  Netflix: 1.0,
  Spotify: 1.0,
  Other: 1.0,
};

function roundPrice(value: number): number {
  if (value >= 10000) return Math.round(value / 50) * 50 - 1;
  if (value >= 1000) return Math.round(value / 10) * 10 - 1;
  return Math.round(value);
}

export function generateSeedPriceHistory(
  anchorDate: Date = new Date()
): PriceHistoryByProduct {
  const history: PriceHistoryByProduct = {};

  for (const product of SEED_PRODUCTS) {
    history[product.id] = {};

    for (const variant of product.variants) {
      const profile = VARIANT_PROFILES[variant.id];
      const storeMap: Partial<Record<Store, PricePoint[]>> = {};

      for (const store of profile.stores) {
        const rng = mulberry32(
          hashString(`${product.id}:${variant.id}:${store}`)
        );
        const points: PricePoint[] = [];
        const mult = STORE_MULTIPLIER[store] ?? 1.0;

        for (let dayIdx = 0; dayIdx < 180; dayIdx += 1) {
          const daysAgo = 179 - dayIdx;
          const date = daysAgoISO(daysAgo, anchorDate);
          const isOos =
            profile.oosRange !== undefined &&
            dayIdx >= profile.oosRange[0] &&
            dayIdx <= profile.oosRange[1];

          if (isOos) {
            // Deliberately emit a low stale price on OOS days to verify OOS filtering
            points.push({
              date,
              price: Math.round(profile.genuineLow * 0.7),
              mrp: variant.mrp,
              inStock: false,
            });
            continue;
          }

          let price = profile.basePrice;
          let mrp = variant.mrp;

          // Subtle deterministic daily wave + noise
          const wave = Math.sin(dayIdx / 9) * (profile.basePrice * 0.015);
          const noise = randInt(rng, -1, 1) * (profile.basePrice * 0.008);
          price = profile.basePrice + wave + noise;

          // Earlier genuine sale event (~120 days ago -> dayIdx 58..61)
          if (dayIdx >= 58 && dayIdx <= 61) {
            price = profile.genuineLow + profile.basePrice * 0.01;
          }

          // Mid-cycle genuine sale event (~60 days ago -> dayIdx 116..119)
          if (dayIdx >= 116 && dayIdx <= 119) {
            price = profile.genuineLow;
          }

          // Recent sale / fake-hike pattern (~12 days ago)
          if (profile.hasFakeHike) {
            // Trailing 30d stability (dayIdx 134..163) so median stays clean around basePrice
            if (dayIdx >= 134 && dayIdx <= 163) {
              const jitter = Math.max(5, Math.round(profile.basePrice * 0.004));
              price = profile.basePrice + randInt(rng, -1, 1) * jitter;
            }
            // Pre-sale hike for 5 days (dayIdx 164..168): raise price while MRP stays normal
            // Ensure discount drops far enough below MRP so sale day creates >=25pp jump
            if (dayIdx >= 164 && dayIdx <= 168) {
              price =
                variant.mrp / profile.basePrice > 2
                  ? Math.round(variant.mrp * 0.67)
                  : Math.round(profile.basePrice * 1.19);
            }
            // Sale event (dayIdx 169..172): inflate displayed MRP + drop price near pre-hike median
            if (dayIdx >= 169 && dayIdx <= 172) {
              mrp = Math.round(variant.mrp * 1.16);
              price = Math.round(profile.basePrice * 0.955);
            }
          } else if (dayIdx >= 169 && dayIdx <= 172) {
            // Genuine modest sale dip without fake pre-hike
            price = Math.round((profile.genuineLow + profile.basePrice) / 2);
          }

          // Post-buy recent drop trajectory (days 173..179)
          if (
            profile.recentDropStart !== undefined &&
            profile.preDropPrice !== undefined &&
            dayIdx >= 172 &&
            dayIdx < profile.recentDropStart
          ) {
            price = profile.preDropPrice;
          }

          // Final days converging to todayPrice
          if (dayIdx === 179 || (profile.recentDropStart && dayIdx >= profile.recentDropStart)) {
            price = profile.todayPrice;
          }

          const storePrice =
            dayIdx === 179 && store === profile.stores[0]
              ? profile.todayPrice
              : roundPrice(price * mult);

          // For hero S24 FE 128GB ensure Amazon India is cheapest today at exact todayPrice
          const finalPrice =
            dayIdx === 179 && store === profile.stores[0]
              ? profile.todayPrice
              : Math.max(storePrice, Math.round(profile.genuineLow * 0.95));

          points.push({
            date,
            price: finalPrice,
            mrp: Math.max(mrp, finalPrice),
            inStock: true,
          });
        }

        storeMap[store] = points;
      }

      history[product.id][variant.id] = storeMap;
    }
  }

  return history;
}

function buildBankOffers(store: Store, price: number): BankOffer[] {
  if (store === "Blinkit" || store === "Swiggy Instamart" || store === "Zepto") {
    return [
      {
        label: "₹40 off on UPI above ₹299",
        type: "flat",
        value: price >= 299 ? 40 : 0,
      },
    ];
  }

  const offersByStore: Partial<Record<Store, BankOffer[]>> = {
    "Amazon India": [
      {
        label: "10% instant discount on HDFC Credit Cards (up to ₹1,500)",
        type: "percent",
        value: 10,
        cap: 1500,
      },
      {
        label: "5% back on Amazon Pay ICICI Card",
        type: "percent",
        value: 5,
        cap: 1250,
      },
    ],
    Flipkart: [
      {
        label: "10% off on Axis Bank Credit Cards (up to ₹1,250)",
        type: "percent",
        value: 10,
        cap: 1250,
      },
      { label: "₹750 instant off on UPI", type: "flat", value: price > 4000 ? 750 : 200 },
    ],
    Croma: [
      {
        label: "₹1,500 instant off on ICICI Credit EMI",
        type: "flat",
        value: price > 15000 ? 1500 : 400,
      },
      { label: "5% off on Tata Neu Card (up to ₹1,000)", type: "percent", value: 5, cap: 1000 },
    ],
    "Reliance Digital": [
      {
        label: "7.5% instant discount on SBI Cards (up to ₹1,500)",
        type: "percent",
        value: 7.5,
        cap: 1500,
      },
    ],
    Myntra: [
      {
        label: "10% instant off on Kotak Cards (up to ₹500)",
        type: "percent",
        value: 10,
        cap: 500,
      },
    ],
  };

  return offersByStore[store] ?? [{ label: "₹500 off on UPI", type: "flat", value: 500 }];
}

export function generateSeedStoreOffers(
  history: PriceHistoryByProduct
): StoreOffersByProduct {
  const offersByProduct: StoreOffersByProduct = {};

  for (const product of SEED_PRODUCTS) {
    const productOffers: StoreOffer[] = [];

    for (const variant of product.variants) {
      const storeHist = history[product.id]?.[variant.id] ?? {};
      const stores = Object.keys(storeHist) as Store[];

      stores.forEach((store, idx) => {
        const points = storeHist[store] ?? [];
        const latest = points[points.length - 1];
        const rng = mulberry32(
          hashString(`offer:${product.id}:${variant.id}:${store}`)
        );
        const price = latest?.price ?? variant.mrp;
        const mrp = latest?.mrp ?? variant.mrp;

        const deliveryFee =
          store === "Blinkit" || store === "Zepto" || store === "Swiggy Instamart"
            ? 25
            : price >= 1000
            ? 0
            : 49;

        const platformFee =
          store === "Flipkart"
            ? 19
            : store === "Blinkit" || store === "Zepto" || store === "Swiggy Instamart"
            ? 9
            : store === "Myntra"
            ? 20
            : 0;

        // Make one secondary store occasionally out of stock for realism
        const inStock = !(variant.id === "ip15-256-blue" && idx === 2);

        productOffers.push({
          store,
          variantId: variant.id,
          price,
          mrp,
          deliveryFee,
          platformFee,
          bankOffers: buildBankOffers(store, price),
          sellerRating: Number((4.1 + (rng() * 0.6)).toFixed(1)),
          ratingCount: randInt(rng, 420, 12800),
          inStock,
        });
      });
    }

    offersByProduct[product.id] = productOffers;
  }

  return offersByProduct;
}
