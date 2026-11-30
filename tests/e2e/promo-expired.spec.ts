import { test, expect } from "@playwright/test";
import { sql } from "./helpers";

// Default suite build has an EXPIRED promotion window (tests/e2e/env.ts).
test.skip(!!process.env.E2E_PROMO, "expired-window build only");

test("expired promotion: no banner, no struck-through prices, normal prices charged", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /48 hours only/i })).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(page.locator("span.line-through")).toHaveCount(0);
  const res = await request.post("/api/checkout", {
    headers: { origin: "http://localhost:3100" },
    data: {
      items: [{ productId: "fully-seasoned-pickup-hardwood", quantity: 2 }],
      fulfilment: "DELIVERY",
      customerName: "Expired Test",
      phone: "07700 900999",
      email: "expired@example.test",
      addressLine1: "9 Hill Road",
      addressLine2: "",
      town: "Crieff",
      postcode: "PH7 4BB",
      notes: "",
      website: "",
    },
  });
  const token = (await res.json()).redirectUrl.split("/order/")[1];
  const [o] = await sql<{ total_pence: number }>("select total_pence from orders where access_token = $1", [token]);
  expect(o.total_pence).toBe(38000); // 2 × £190, no discount
});
