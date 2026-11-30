"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BasketIcon, PhoneIcon } from "./icons";
import { basketCount, useBasket } from "./cart/cart-store";
import { formatPenceShort } from "@/lib/money";
import { usePromoActive } from "./promo/promo-clock";

/**
 * Sticky bottom bar on phones: Call + Shop/Basket are always one tap away.
 * Hidden on the basket page (which has its own submit button) and admin.
 */
export function MobileActionBar({
  phoneE164,
  phoneDisplay,
  prices,
  promoPrices,
}: {
  phoneE164: string;
  phoneDisplay: string;
  /** null when live prices couldn't be loaded — then no total is shown. */
  prices: Record<string, number> | null;
  /** Promotional unit prices for qualifying products, used only while the promotion is running. */
  promoPrices: Record<string, number>;
}) {
  const promoActive = usePromoActive();
  const pathname = usePathname();
  const b = useBasket();
  const count = basketCount(b);
  if (pathname.startsWith("/basket") || pathname.startsWith("/checkout") || pathname.startsWith("/order")) return null;

  const subtotal = prices
    ? Object.entries(b).reduce((s, [id, q]) => s + ((promoActive ? promoPrices[id] : undefined) ?? prices[id] ?? 0) * q, 0)
    : null;

  return (
    <div className="bg-char-900/97 fixed inset-x-0 bottom-0 z-40 border-t border-black/20 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,.25)] md:hidden">
      <div className="grid grid-cols-2 gap-2">
        <a
          href={`tel:${phoneE164}`}
          className="btn btn-outline-light min-h-12 gap-1.5 px-2 text-base tracking-wide"
          aria-label={`Call Timber & Flame on ${phoneDisplay}`}
        >
          <PhoneIcon className="h-5 w-5 shrink-0" />
          {phoneDisplay}
        </a>
        {count > 0 ? (
          <Link
            href="/basket"
            className="btn btn-primary min-h-12 px-2"
            aria-label={`Basket, ${count} items${subtotal !== null ? `, ${formatPenceShort(subtotal)}` : ""}`}
          >
            <BasketIcon className="h-5 w-5" />({count}){subtotal !== null && ` · ${formatPenceShort(subtotal)}`}
          </Link>
        ) : (
          <Link href="/shop" className="btn btn-primary min-h-12 px-2">
            Order now
          </Link>
        )}
      </div>
    </div>
  );
}
