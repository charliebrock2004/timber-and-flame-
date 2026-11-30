"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";

/**
 * TIMBER & FLAME: CHOPPING CHALLENGE — a small, self-contained canvas game.
 * No network, no database: the personal best and mute setting live in
 * localStorage. Nothing plays until the visitor presses Play.
 */

type Side = "L" | "R";
type Seg = Side | null;
type Phase = "start" | "play" | "over";

const W = 360; // logical canvas size; scaled to the screen
const H = 560;
const SEG_H = 72;
const TRUNK_W = 78;
const GROUND_Y = H - 70;
const SEGMENTS = 9;
const BEST_KEY = "tf-chop-best";
const MUTE_KEY = "tf-chop-muted";

const C = {
  ember: "#972530",
  emberDark: "#5e141a",
  emberLight: "#c9454a",
  amber: "#c8702a",
  cream: "#fbf8f4",
  wood: "#774d37",
  woodDark: "#3a2419",
  woodLight: "#b89a83",
  moss: "#3f6b3f",
  char: "#1c1a19",
};

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private mode — ignore */
  }
}

function nextSeg(prev: Seg): Seg {
  if (prev) return null; // always leave a gap after a branch so it's beatable
  const r = Math.random();
  return r < 0.4 ? "L" : r < 0.8 ? "R" : null;
}

type State = {
  segs: Seg[];
  side: Side;
  score: number;
  time: number; // 0..1
  swing: number; // seconds left on the chop animation
  flying: { side: Side; t: number; branch: Seg }[];
  dead: boolean;
  shake: number;
};

function freshState(): State {
  const segs: Seg[] = [null, null];
  while (segs.length < SEGMENTS) segs.push(nextSeg(segs[segs.length - 1]));
  return { segs, side: "L", score: 0, time: 0.6, swing: 0, flying: [], dead: false, shake: 0 };
}

// ── Tiny synthesised sounds (Web Audio, no files) ─────────────────────────
let ctx: AudioContext | null = null;
function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0) {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch {
    /* audio unavailable — play silently */
  }
}
const sfx = {
  chop: () => tone(180 + Math.random() * 40, 0.09, "square", 0.08, -90),
  over: () => {
    tone(220, 0.35, "sawtooth", 0.1, -160);
    setTimeout(() => tone(110, 0.4, "sawtooth", 0.08, -60), 120);
  },
};

// ── Drawing ────────────────────────────────────────────────────────────────
function drawScene(g: CanvasRenderingContext2D, s: State) {
  const cx = W / 2;
  g.save();
  if (s.shake > 0) g.translate((Math.random() - 0.5) * 10 * s.shake, (Math.random() - 0.5) * 6 * s.shake);

  // Dusk sky
  const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, "#2b1b14");
  sky.addColorStop(0.6, "#5e3c2b");
  sky.addColorStop(1, "#c8702a");
  g.fillStyle = sky;
  g.fillRect(-20, -20, W + 40, H + 40);

  // Pine silhouettes
  const pines = (y: number, color: string, step: number, h: number, off: number) => {
    g.fillStyle = color;
    for (let x = -off; x < W + step; x += step) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + step / 2, y - h - ((x * 7) % 23));
      g.lineTo(x + step, y);
      g.fill();
    }
  };
  pines(GROUND_Y, "#3a2419", 46, 90, 10);
  pines(GROUND_Y, "#2b1b14", 64, 60, 30);

  // Ground
  g.fillStyle = "#2a3a22";
  g.fillRect(-20, GROUND_Y, W + 40, H - GROUND_Y + 20);
  g.fillStyle = C.moss;
  g.fillRect(-20, GROUND_Y, W + 40, 8);

  // Stump
  g.fillStyle = C.woodDark;
  g.fillRect(cx - TRUNK_W / 2 - 8, GROUND_Y - 22, TRUNK_W + 16, 26);

  // Trunk + branches (index 0 is the lowest log)
  for (let i = 0; i < s.segs.length; i++) {
    const y = GROUND_Y - 22 - (i + 1) * SEG_H;
    if (y + SEG_H < 0) break;
    drawLog(g, cx, y, i);
    const b = s.segs[i];
    if (b) drawBranch(g, cx, y, b);
  }

  // Flying chopped logs
  for (const f of s.flying) {
    const dir = f.side === "L" ? 1 : -1; // log flies away from the chopper
    const x = cx + dir * f.t * 420;
    const y = GROUND_Y - 22 - SEG_H - f.t * 120 + f.t * f.t * 380;
    g.save();
    g.translate(x, y + SEG_H / 2);
    g.rotate(dir * f.t * 6);
    drawLog(g, 0, -SEG_H / 2, 0);
    if (f.branch) drawBranch(g, 0, -SEG_H / 2, f.branch);
    g.restore();
  }

  drawJack(g, s);
  g.restore();
}

function drawLog(g: CanvasRenderingContext2D, cx: number, y: number, i: number) {
  const x = cx - TRUNK_W / 2;
  const grad = g.createLinearGradient(x, 0, x + TRUNK_W, 0);
  grad.addColorStop(0, "#5e3c2b");
  grad.addColorStop(0.45, i % 2 ? "#8a5a40" : C.wood);
  grad.addColorStop(1, "#4a2f21");
  g.fillStyle = grad;
  g.fillRect(x, y, TRUNK_W, SEG_H);
  g.strokeStyle = "rgba(43,27,20,.55)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + 18, y + 10);
  g.lineTo(x + 22, y + SEG_H - 12);
  g.moveTo(x + TRUNK_W - 24, y + 16);
  g.lineTo(x + TRUNK_W - 20, y + SEG_H - 6);
  g.stroke();
  g.fillStyle = "rgba(43,27,20,.45)";
  g.fillRect(x, y + SEG_H - 3, TRUNK_W, 3);
}

function drawBranch(g: CanvasRenderingContext2D, cx: number, y: number, side: Side) {
  const dir = side === "L" ? -1 : 1;
  const x0 = cx + (dir * TRUNK_W) / 2;
  const len = 104;
  g.fillStyle = C.woodDark;
  g.beginPath();
  g.moveTo(x0, y + SEG_H / 2 - 9);
  g.lineTo(x0 + dir * len, y + SEG_H / 2 - 4);
  g.lineTo(x0 + dir * len, y + SEG_H / 2 + 4);
  g.lineTo(x0, y + SEG_H / 2 + 9);
  g.fill();
  // leaf tufts
  g.fillStyle = C.moss;
  for (const k of [0.55, 0.85]) {
    g.beginPath();
    g.arc(x0 + dir * len * k, y + SEG_H / 2 - 8, 13, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#2f5230";
  g.beginPath();
  g.arc(x0 + dir * len, y + SEG_H / 2 - 2, 11, 0, Math.PI * 2);
  g.fill();
}

function drawJack(g: CanvasRenderingContext2D, s: State) {
  const dir = s.side === "L" ? -1 : 1; // which side of the tree he stands on
  const x = W / 2 + dir * (TRUNK_W / 2 + 46);
  const feet = GROUND_Y + 2;
  g.save();
  g.translate(x, feet);
  g.scale(-dir, 1); // face the tree
  if (s.dead) {
    g.rotate(-1.2);
    g.globalAlpha = 0.9;
  }

  // legs
  g.fillStyle = "#2b2f3a";
  g.fillRect(-12, -34, 10, 34);
  g.fillRect(3, -34, 10, 34);
  g.fillStyle = C.char;
  g.fillRect(-14, -6, 14, 6);
  g.fillRect(2, -6, 14, 6);

  // body — Timber & Flame plaid shirt
  g.fillStyle = C.ember;
  g.fillRect(-16, -78, 32, 46);
  g.fillStyle = C.emberDark;
  for (let i = 0; i < 4; i++) g.fillRect(-16, -74 + i * 12, 32, 4);
  g.fillRect(-6, -78, 4, 46);
  g.fillRect(8, -78, 4, 46);
  // belt
  g.fillStyle = C.woodDark;
  g.fillRect(-16, -36, 32, 5);

  // head
  g.fillStyle = "#e8b48f";
  g.fillRect(-11, -100, 22, 22);
  // beard
  g.fillStyle = "#6b3a22";
  g.fillRect(-11, -86, 22, 10);
  // eye
  g.fillStyle = C.char;
  g.fillRect(4, -95, 3, 3);
  // beanie
  g.fillStyle = C.amber;
  g.fillRect(-13, -108, 26, 10);
  g.fillStyle = C.cream;
  g.fillRect(-13, -100, 26, 3);

  // arm + axe, swinging toward the tree (+x after the flip)
  g.save();
  g.translate(6, -70);
  g.rotate(s.swing > 0 ? 0.25 : -1.5); // raised, or mid-chop
  g.fillStyle = C.ember;
  g.fillRect(-4, -4, 22, 9); // arm
  g.fillStyle = "#e8b48f";
  g.fillRect(16, -4, 7, 9); // hand
  // handle
  g.fillStyle = C.woodLight;
  g.fillRect(18, -26, 5, 44);
  // axe head — ember red with cream edge
  g.fillStyle = C.emberLight;
  g.beginPath();
  g.moveTo(23, -26);
  g.lineTo(40, -32);
  g.lineTo(40, -10);
  g.lineTo(23, -14);
  g.fill();
  g.fillStyle = C.cream;
  g.fillRect(38, -32, 3, 22);
  g.restore();

  g.restore();
}

// ── Component ──────────────────────────────────────────────────────────────
export default function ChoppingGame({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef<State>(freshState());
  const phaseRef = useRef<Phase>("start");
  // Client-only component (loaded with ssr: false), so localStorage is safe here.
  const [muted, setMuted] = useState(() => read(MUTE_KEY) === "1");
  const mutedRef = useRef(muted);
  const [phase, setPhase] = useState<Phase>("start");
  const [score, setScore] = useState(0);
  const [time, setTime] = useState(0.6);
  const [best, setBest] = useState(() => Number(read(BEST_KEY)) || 0);
  const [newBest, setNewBest] = useState(false);

  const end = useCallback(() => {
    const s = state.current;
    s.dead = true;
    s.shake = 1;
    phaseRef.current = "over";
    if (!mutedRef.current) sfx.over();
    const prev = Number(read(BEST_KEY)) || 0;
    if (s.score > prev) write(BEST_KEY, String(s.score));
    setNewBest(s.score > prev && s.score > 0);
    setBest(Math.max(prev, s.score));
    setTimeout(() => setPhase("over"), 450);
  }, []);

  const start = useCallback(() => {
    state.current = freshState();
    phaseRef.current = "play";
    setScore(0);
    setTime(0.6);
    setNewBest(false);
    setPhase("play");
  }, []);

  const chop = useCallback(
    (side: Side) => {
      if (phaseRef.current !== "play") return;
      const s = state.current;
      s.side = side;
      if (s.segs[0] === side) return end(); // walked into a branch
      const cut = s.segs.shift()!;
      s.segs.push(nextSeg(s.segs[s.segs.length - 1]));
      s.flying.push({ side, t: 0, branch: cut });
      s.swing = 0.12;
      s.score += 1;
      s.time = Math.min(1, s.time + Math.max(0.035, 0.09 - s.score * 0.0007));
      setScore(s.score);
      if (!mutedRef.current) sfx.chop();
      if (s.segs[0] === side) end(); // branch dropped onto him
    },
    [end],
  );

  // Game loop: timer drain + drawing
  useEffect(() => {
    const cv = canvasRef.current!;
    const g = cv.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr;
    cv.height = H * dpr;
    g.scale(dpr, dpr);
    let last = performance.now();
    let raf = 0;
    let uiTick = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = state.current;
      if (phaseRef.current === "play") {
        const drain = Math.min(0.75, 0.16 + s.score * 0.0045); // speeds up as you score
        s.time -= drain * dt;
        if (s.time <= 0) {
          s.time = 0;
          end();
        }
        uiTick += dt;
        if (uiTick > 0.05) {
          uiTick = 0;
          setTime(s.time);
        }
      }
      s.swing = Math.max(0, s.swing - dt);
      s.shake = Math.max(0, s.shake - dt * 2.5);
      s.flying = s.flying.filter((f) => (f.t += dt * 1.8) < 1.2);
      drawScene(g, s);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [end]);

  // Keyboard + Escape; lock page scroll while open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (["ArrowLeft", "a", "A"].includes(e.key)) {
        e.preventDefault();
        chop("L");
      } else if (["ArrowRight", "d", "D"].includes(e.key)) {
        e.preventDefault();
        chop("R");
      } else if ((e.key === " " || e.key === "Enter") && phaseRef.current !== "play") {
        e.preventDefault();
        start();
      }
    };
    window.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prevOverflow;
    };
  }, [chop, start, onClose]);

  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== "play") return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    chop(e.clientX - r.left < r.width / 2 ? "L" : "R");
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    mutedRef.current = m;
    write(MUTE_KEY, m ? "1" : "0");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Timber & Flame: Chopping Challenge"
      className="bg-char-950/90 fixed inset-0 z-[60] flex items-center justify-center backdrop-blur-sm sm:p-4"
    >
      <div className="bg-wood-900 relative flex h-full max-h-[100dvh] w-full flex-col overflow-hidden shadow-2xl sm:h-auto sm:max-w-[400px] sm:rounded-2xl sm:border sm:border-white/10">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
          <button
            type="button"
            onClick={toggleMute}
            className="label flex h-11 min-w-11 items-center justify-center rounded-full bg-white/10 px-3 text-white hover:bg-white/20"
            aria-label={muted ? "Turn sound on" : "Mute sound"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
          <p className="label text-cream-100 text-center text-sm tracking-[0.14em] uppercase">Chopping Challenge</p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-2xl leading-none text-white hover:bg-white/20"
            aria-label="Close game"
          >
            ×
          </button>
        </div>

        {/* Play area */}
        <div
          className="relative flex-1 touch-none select-none sm:flex-none"
          style={{ WebkitTapHighlightColor: "transparent" }}
          onPointerDown={onPointer}
        >
          <canvas ref={canvasRef} className="block h-full w-full object-cover sm:aspect-[360/560] sm:h-auto" />

          {/* HUD */}
          {phase === "play" && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-2">
              <div className="h-4 w-48 overflow-hidden rounded-full border-2 border-white/80 bg-black/40">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${time * 100}%`,
                    background: time < 0.25 ? "#c9454a" : "linear-gradient(90deg,#c8702a,#972530)",
                  }}
                />
              </div>
              <span className="label text-6xl font-semibold text-white drop-shadow-[0_3px_0_rgba(0,0,0,.45)]" data-testid="chop-score">
                {score}
              </span>
            </div>
          )}

          {/* Start / game-over card */}
          {phase !== "play" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 p-5">
              <div className="bg-cream-50 text-ink w-full max-w-[300px] rounded-2xl p-5 text-center shadow-2xl">
                <div className="bg-char-900 -mx-5 -mt-5 mb-4 rounded-t-2xl px-6 py-4">
                  <Logo tone="light" className="mx-auto h-auto w-40" sizes="160px" />
                </div>
                {phase === "start" ? (
                  <>
                    <h2 className="text-ember-700 text-2xl font-bold">Chopping Challenge</h2>
                    <p className="text-ink-soft mt-2 text-sm leading-snug">
                      Tap the <strong>left</strong> or <strong>right</strong> side to chop. Dodge the branches and keep chopping before the
                      timer runs out!
                    </p>
                    <p className="text-ink-soft mt-1 hidden text-xs sm:block">Keyboard: ← / → (or A / D)</p>
                  </>
                ) : (
                  <>
                    <h2 className="text-ember-700 text-2xl font-bold">Timber!</h2>
                    <p className="label text-ink-soft mt-2 text-sm tracking-widest uppercase">Score</p>
                    <p className="label text-5xl leading-none font-semibold" data-testid="chop-final">
                      {score}
                    </p>
                    {newBest && <p className="text-moss mt-1 text-sm font-bold">New personal best! 🔥</p>}
                  </>
                )}
                <p className="text-ink-soft mt-3 text-sm">
                  Personal best: <strong className="text-ink">{best}</strong>
                </p>
                <button type="button" onClick={start} className="btn btn-primary mt-4 min-h-12 w-full text-lg">
                  {phase === "start" ? "Play" : "Play again"}
                </button>
                {phase === "over" && (
                  <button type="button" onClick={onClose} className="text-ink-soft mt-3 min-h-11 w-full text-sm font-semibold underline">
                    Return to website
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
