import type { BankOffer, StoreOffer } from "@/lib/types";

export interface NetEffectiveBreakdown {
  basePrice: number;
  deliveryFee: number;
  platformFee: number;
  bankDiscount: number;
  appliedOffer: BankOffer | null;
  appliedOfferIndex: number; // -1 when no bank offer applied
  netEffective: number;
}

export function calculateBankOfferDiscount(
  price: number,
  offer: BankOffer
): number {
  if (price <= 0) return 0;
  if (offer.type === "flat") {
    return Math.round(Math.min(price, Math.max(0, offer.value)));
  }
  const raw = (offer.value / 100) * price;
  const capped = offer.cap !== undefined ? Math.min(raw, offer.cap) : raw;
  return Math.round(Math.min(price, Math.max(0, capped)));
}

/**
 * Computes net effective price:
 * `effective = price + deliveryFee + platformFee - bankDiscount`, clamped >= 0.
 *
 * Pass `selectedOfferIndex` as:
 * - `undefined` to automatically pick the best applicable bank offer
 * - `-1` to exclude bank/UPI offers
 * - `>= 0` to apply a specific bank offer index
 */
export function computeNetEffectivePrice(
  offer: Pick<
    StoreOffer,
    "price" | "deliveryFee" | "platformFee" | "bankOffers"
  >,
  selectedOfferIndex?: number
): NetEffectiveBreakdown {
  let appliedOffer: BankOffer | null = null;
  let appliedOfferIndex = -1;
  let bankDiscount = 0;

  if (selectedOfferIndex === -1) {
    bankDiscount = 0;
  } else if (
    selectedOfferIndex !== undefined &&
    selectedOfferIndex >= 0 &&
    offer.bankOffers[selectedOfferIndex]
  ) {
    appliedOffer = offer.bankOffers[selectedOfferIndex];
    appliedOfferIndex = selectedOfferIndex;
    bankDiscount = calculateBankOfferDiscount(offer.price, appliedOffer);
  } else {
    offer.bankOffers.forEach((candidate, idx) => {
      const disc = calculateBankOfferDiscount(offer.price, candidate);
      if (disc > bankDiscount) {
        bankDiscount = disc;
        appliedOffer = candidate;
        appliedOfferIndex = idx;
      }
    });
  }

  const netEffective = Math.max(
    0,
    offer.price + offer.deliveryFee + offer.platformFee - bankDiscount
  );

  return {
    basePrice: offer.price,
    deliveryFee: offer.deliveryFee,
    platformFee: offer.platformFee,
    bankDiscount,
    appliedOffer,
    appliedOfferIndex,
    netEffective,
  };
}
