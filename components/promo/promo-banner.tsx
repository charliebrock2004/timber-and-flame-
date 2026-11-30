"use client";

import { PROMOTION } from "@/config/promotion";
import { usePromoActive, usePromoNow } from "./promo-clock";

const pad = (n: number) => String(n).padStart(2, "0");

const endsLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Europe/London",
}).format(PROMOTION.endsAtMs);

/** Homepage banner for the limited-time offer. Disappears by itself when the fixed end time passes. */
export function PromoBanner() {
  const active = usePromoActive();
  const now = usePromoNow();
  if (!active) return null;

  const left = Math.max(0, PROMOTION.endsAtMs - now);
  const total = Math.floor(left / 1000);
  const units = [
    { label: "Hours", value: pad(Math.floor(total / 3600)) },
    { label: "Minutes", value: pad(Math.floor((total % 3600) / 60)) },
    { label: "Seconds", value: pad(total % 60) },
  ];

  return (
    <section aria-labelledby="promo-heading" className="bg-ember-800 text-cream-50 border-amber border-y-4">
      <div className="container-site flex flex-col items-center gap-5 py-6 text-center md:py-8 lg:flex-row lg:justify-between lg:text-left">
        <div className="max-w-2xl">
          <h2 id="promo-heading" className="label text-2xl leading-tight font-semibold tracking-wide uppercase md:text-4xl">
            48 hours only – get 5% off fully seasoned firewood
          </h2>
          <p className="text-cream-200 mt-2 text-base md:text-lg">
            Stock up on quality fully seasoned firewood and save 5% for a limited time. Don&apos;t miss out!
          </p>
          <p className="text-ember-200 mt-1 text-sm">Offer ends {endsLabel}.</p>
        </div>
        <div className="flex flex-col items-center gap-4">
          <div role="timer" aria-label="Time left on the offer" className="flex items-start gap-2">
            {units.map((u, i) => (
              <div key={u.label} className="flex items-start gap-2">
                <div className="bg-char-900 min-w-[4.5rem] rounded-lg px-3 py-2 text-center ring-1 ring-white/15">
                  <span className="label block text-4xl leading-none font-semibold tabular-nums md:text-5xl">{u.value}</span>
                  <span className="label text-ember-200 mt-1 block text-[0.65rem] tracking-[0.18em] uppercase">{u.label}</span>
                </div>
                {i < units.length - 1 && <span className="label text-ember-200 pt-1 text-3xl leading-none">:</span>}
              </div>
            ))}
          </div>
          <a
            href="#fully-seasoned-heading"
            className="btn bg-amber text-char-950 w-full px-8 text-lg uppercase hover:brightness-110 sm:w-auto"
          >
            Shop the offer
          </a>
        </div>
      </div>
    </section>
  );
}
