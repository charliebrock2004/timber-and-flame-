import { test, expect } from "@playwright/test";
import { sql } from "./helpers";

// Runs only against a build with an OPEN promotion window:
//   E2E_PROMO=1 npm run test:e2e -- promo.spec.ts   (see tests/e2e/env.ts)
test.skip(!process.env.E2E_PROMO, "needs E2E_PROMO=1 build");

const FULLY = [
  ["fully-seasoned-pickup-load", "Fully Seasoned Pickup Loads", "Softwood", "£170.00", "£161.50", 16150],
  ["fully-seasoned-pickup-hardwood", "Fully Seasoned Pickup Loads", "Hardwood", "£190.00", "£180.50", 18050],
  ["fully-seasoned-bulk-softwood", "Fully Seasoned Bulk Bags", "Softwood", "£115.00", "£109.25", 10925],
  ["fully-seasoned-bulk-bag", "Fully Seasoned Bulk Bags", "Hardwood", "£135.00", "£128.25", 12825],
] as const;

const apiBody = (items: { productId: string; quantity: number }[]) => ({
  items,
  fulfilment: "DELIVERY",
  customerName: "Promo Test",
  phone: "07700 900999",
  email: "promo@example.test",
  addressLine1: "9 Hill Road",
  addressLine2: "",
  town: "Crieff",
  postcode: "PH7 4BB",
  notes: "",
  website: "",
});

test("banner shows with a live countdown and the shop-the-offer link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /48 hours only – get 5% off fully seasoned firewood/i })).toBeVisible();
  await expect(page.getByText("Stock up on quality fully seasoned firewood and save 5% for a limited time. Don't miss out!")).toBeVisible();
  const timer = page.getByRole("timer");
  const a = await timer.innerText();
  await page.waitForTimeout(2200);
  expect(await timer.innerText()).not.toBe(a);
  await page.getByRole("link", { name: "Shop the offer" }).click();
  await expect(page).toHaveURL(/#fully-seasoned-heading$/);
});

for (const [id, group, wood, was, now, pence] of FULLY) {
  test(`${wood} ${group}: ${was} struck through, ${now} shown, basket and server charge ${now}`, async ({ page, request }) => {
    await page.goto("/shop");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const card = page.locator("article").filter({ has: page.getByRole("heading", { name: group, exact: true }) });
    await card.getByRole("radio", { name: new RegExp(`^${wood}`) }).click();
    await expect(card.locator("span.line-through")).toHaveText(new RegExp(was.replace(".", "\\.")));
    await expect(card.getByText(now, { exact: true }).first()).toBeVisible();
    await expect(card.getByText(/5% off – save/)).toBeVisible();
    await card.getByRole("button", { name: /Increase/ }).click();
    await card.getByRole("button", { name: /Add to basket/ }).click();
    await page.goto("/basket");
    await expect(page.getByText(`2 × ${now} = £${((pence * 2) / 100).toFixed(2)}`)).toBeVisible();

    const res = await request.post("/api/checkout", {
      data: apiBody([{ productId: id, quantity: 2 }]),
      headers: { origin: "http://localhost:3100" },
    });
    expect(res.status()).toBe(200);
    const token = (await res.json()).redirectUrl.split("/order/")[1];
    const [o] = await sql<{ id: string; total_pence: number }>("select id, total_pence from orders where access_token = $1", [token]);
    expect(o.total_pence).toBe(pence * 2);
    const [row] = await sql<{ unit_price_pence: number }>("select unit_price_pence from order_items where order_id = $1", [o.id]);
    expect(row.unit_price_pence).toBe(pence);
    // The normal price in the database is untouched.
    const [p] = await sql<{ price_pence: number }>("select price_pence from products where id = $1", [id]);
    expect(`£${(p.price_pence / 100).toFixed(2)}`).toBe(was);
  });
}

test("part-seasoned products are never discounted", async ({ page, request }) => {
  await page.goto("/shop");
  for (const [group, price] of [
    ["Part-Seasoned Pickup Loads", "£95"],
    ["Part-Seasoned Bulk Bags", "£65"],
  ]) {
    const card = page.locator("article").filter({ has: page.getByRole("heading", { name: group, exact: true }) });
    await expect(card.getByText(price, { exact: true }).first()).toBeVisible();
    await expect(card.locator("span.line-through")).toHaveCount(0);
    await expect(card.getByText(/5% off/)).toHaveCount(0);
  }
  for (const [id, pence] of [
    ["pickup-load", 9500],
    ["bulk-bag-of-logs", 6500],
  ] as const) {
    const res = await request.post("/api/checkout", {
      data: apiBody([{ productId: id, quantity: 3 }]),
      headers: { origin: "http://localhost:3100" },
    });
    const token = (await res.json()).redirectUrl.split("/order/")[1];
    const [o] = await sql<{ total_pence: number }>("select total_pence from orders where access_token = $1", [token]);
    expect(o.total_pence).toBe(pence * 3);
  }
});
