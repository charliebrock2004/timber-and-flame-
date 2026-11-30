/**
 * ─────────────────────────────────────────────────────────────
 *  LIMITED-TIME PROMOTION — one place to set (or end) a campaign
 * ─────────────────────────────────────────────────────────────
 * A temporary price override: the normal prices in the database and in
 * config/catalog.ts are never changed. While the window is open, the products
 * in `productIds` (and ONLY those) are sold at `discountPercent` off. The
 * server applies it to every order, so what's shown is what's charged.
 *
 * The window is a fixed pair of timestamps, so reloading the page or visiting
 * from another device never restarts the countdown. `endsAt` is always
 * exactly `durationHours` after `startsAt`.
 *
 * For a new campaign: change `startsAt` (UTC, ISO 8601), the discount and the
 * product ids, then redeploy. To switch the promotion off, set `enabled` to
 * false (or just let it expire).
 *
 * For local testing only, NEXT_PUBLIC_PROMO_STARTS_AT / NEXT_PUBLIC_PROMO_ENDS_AT
 * override the window. Leave them unset in production.
 */
const HOUR_MS = 60 * 60 * 1000;

const startsAtMs = Date.parse(process.env.NEXT_PUBLIC_PROMO_STARTS_AT || "2026-11-30T23:18:00Z");
const durationHours = 48;
const endsAtMs = process.env.NEXT_PUBLIC_PROMO_ENDS_AT
  ? Date.parse(process.env.NEXT_PUBLIC_PROMO_ENDS_AT)
  : startsAtMs + durationHours * HOUR_MS;

export const PROMOTION = {
  enabled: true,
  id: "fully-seasoned-5-off-48h",
  startsAtMs,
  endsAtMs,
  discountPercent: 5,
  /** The four fully seasoned products. Part-seasoned products are deliberately NOT listed. */
  productIds: [
    "fully-seasoned-pickup-load", // softwood pickup load
    "fully-seasoned-pickup-hardwood", // hardwood pickup load
    "fully-seasoned-bulk-softwood", // softwood bulk bag
    "fully-seasoned-bulk-bag", // hardwood bulk bag
  ] as readonly string[],
};
