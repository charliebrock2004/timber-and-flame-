"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { isPromoActiveAt } from "@/lib/promotion";

/**
 * Clock for the promotion. The server's render time is passed in so the first
 * (hydration) render matches the HTML; after that the visitor's own clock is
 * compared with the FIXED promotion timestamps in config/promotion.ts, so a
 * page reload never restarts anything.
 */
const ServerNow = createContext(0);

export function PromoProvider({ serverNow, children }: { serverNow: number; children: React.ReactNode }) {
  return <ServerNow value={serverNow}>{children}</ServerNow>;
}

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const nowSecond = () => Math.floor(Date.now() / 1000) * 1000;

/** Current time, ticking once a second (for the countdown). */
export function usePromoNow(): number {
  const serverNow = useContext(ServerNow);
  return useSyncExternalStore(subscribe, nowSecond, () => serverNow);
}

/** Whether the promotion is running right now. Only re-renders when that changes. */
export function usePromoActive(): boolean {
  const serverNow = useContext(ServerNow);
  return useSyncExternalStore(
    subscribe,
    () => isPromoActiveAt(Date.now()),
    () => isPromoActiveAt(serverNow),
  );
}
