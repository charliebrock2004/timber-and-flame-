import { PROMOTION } from "@/config/promotion";

/** Pure helpers (no server-only code) — used by the server for orders and by the browser for display. */

/** Server clock, read in one place. */
export const serverNowMs = () => Date.now();

export function isPromoActiveAt(nowMs: number): boolean {
  return PROMOTION.enabled && nowMs >= PROMOTION.startsAtMs && nowMs < PROMOTION.endsAtMs;
}

/** True while the promotion could still be shown (not yet over). */
export function isPromoUpcomingOrActive(nowMs: number): boolean {
  return PROMOTION.enabled && nowMs < PROMOTION.endsAtMs;
}

export function isPromoProduct(productId: string): boolean {
  return PROMOTION.productIds.includes(productId);
}

/** The promotional unit price for a qualifying product, or null for any other product. */
export function promoPricePence(productId: string, basePence: number): number | null {
  if (!isPromoProduct(productId)) return null;
  return Math.round((basePence * (100 - PROMOTION.discountPercent)) / 100);
}

/** What one unit costs at this moment: the promo price inside the window for qualifying products, else the normal price. */
export function effectivePricePence(productId: string, basePence: number, nowMs: number): number {
  const promo = isPromoActiveAt(nowMs) ? promoPricePence(productId, basePence) : null;
  return promo ?? basePence;
}
