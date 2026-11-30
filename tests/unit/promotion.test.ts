import test from "node:test";
import assert from "node:assert/strict";
import { PROMOTION } from "../../config/promotion";
import { DEFAULT_PRODUCTS } from "../../config/catalog";
import { effectivePricePence, isPromoActiveAt, promoPricePence } from "../../lib/promotion";
import { buildQuote } from "../../lib/delivery";

const base = (id: string) => DEFAULT_PRODUCTS.find((p) => p.id === id)!.pricePence;
const MID = (PROMOTION.startsAtMs + PROMOTION.endsAtMs) / 2;

test("promotion window is a fixed 48 hours", () => {
  assert.equal(PROMOTION.endsAtMs - PROMOTION.startsAtMs, 48 * 3600 * 1000);
  assert.ok(isPromoActiveAt(PROMOTION.startsAtMs));
  assert.ok(isPromoActiveAt(PROMOTION.endsAtMs - 1));
  assert.ok(!isPromoActiveAt(PROMOTION.startsAtMs - 1));
  assert.ok(!isPromoActiveAt(PROMOTION.endsAtMs));
});

test("the four fully seasoned products get exactly 5% off", () => {
  const expected: Record<string, number> = {
    "fully-seasoned-pickup-hardwood": 18050, // £190 → £180.50
    "fully-seasoned-pickup-load": 16150, // £170 → £161.50
    "fully-seasoned-bulk-bag": 12825, // £135 → £128.25
    "fully-seasoned-bulk-softwood": 10925, // £115 → £109.25
  };
  for (const [id, pence] of Object.entries(expected)) {
    assert.equal(promoPricePence(id, base(id)), pence, id);
    assert.equal(effectivePricePence(id, base(id), MID), pence, id);
  }
});

test("nothing else is discounted: part-seasoned, kindling, salt, firewood bags", () => {
  for (const id of ["pickup-load", "bulk-bag-of-logs", "seasoned-firewood", "kindling", "road-salt"]) {
    assert.equal(promoPricePence(id, base(id)), null, id);
    assert.equal(effectivePricePence(id, base(id), MID), base(id), id);
  }
  assert.equal(base("pickup-load"), 9500);
  assert.equal(base("bulk-bag-of-logs"), 6500);
});

test("outside the window every product is at its normal price again", () => {
  for (const p of DEFAULT_PRODUCTS) {
    assert.equal(effectivePricePence(p.id, p.pricePence, PROMOTION.endsAtMs), p.pricePence);
    assert.equal(effectivePricePence(p.id, p.pricePence, PROMOTION.startsAtMs - 1), p.pricePence);
  }
  assert.deepEqual(
    ["fully-seasoned-pickup-hardwood", "fully-seasoned-pickup-load", "fully-seasoned-bulk-bag", "fully-seasoned-bulk-softwood"].map(base),
    [19000, 17000, 13500, 11500],
  );
});

test("order quote uses promo unit prices with quantity multipliers during the window", () => {
  const rows = DEFAULT_PRODUCTS.map((p) => ({ id: p.id, name: p.name, pricePence: effectivePricePence(p.id, p.pricePence, MID) }));
  const q = buildQuote(
    [
      { productId: "fully-seasoned-pickup-hardwood", quantity: 2 },
      { productId: "pickup-load", quantity: 1 },
    ],
    rows,
    0,
  );
  assert.equal(q.lines[0].unitPricePence, 18050);
  assert.equal(q.lines[0].lineTotalPence, 36100);
  assert.equal(q.lines[1].unitPricePence, 9500);
  assert.equal(q.totalPence, 36100 + 9500);
});
