"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useState } from "react";

// The game code only downloads when someone opens it.
const ChoppingGame = dynamic(() => import("./chopping-game"), { ssr: false });

/** Small floating button that opens the Timber & Flame Chopping Challenge. */
export function GameLauncher() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // Keep the ordering pages free of distractions.
  if (path.startsWith("/checkout") || path.startsWith("/order")) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Play the Timber & Flame Chopping Challenge"
        className="bg-ember-700 hover:bg-ember-600 label fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 flex h-12 items-center gap-1.5 rounded-full border-2 border-white/80 px-4 text-sm font-semibold tracking-wide text-white uppercase shadow-[0_8px_20px_rgba(0,0,0,.35)] transition hover:scale-105 md:right-5 md:bottom-5"
      >
        <span aria-hidden className="text-lg">
          🪓
        </span>{" "}
        Play
      </button>
      {open && <ChoppingGame onClose={() => setOpen(false)} />}
    </>
  );
}
