"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { fmtPrice, fmtUsd, type HlL2Book } from "@/lib/hyperliquid";

/**
 * Orderbook War Arena — Dark 2.5D Isometric Pixel-Art battlefield above
 * the value blocks, driven by live bid vs ask depth.
 *
 * Characters are true 16-bit pixel sprites: string-matrix grids rendered
 * as <rect shapeRendering="crispEdges"> runs (no circles, ellipses or
 * smooth curves). Pixel Fortress + Crystal Core guard each end, a Whale
 * Golem (24x24) represents each side's largest wall with a retro
 * liquidity bar, Minion Knights (14x14, 2-frame run) charge the
 * frontline, and Witches (16x18) lob pixel orbs when medium/large
 * levels (>= $25K) are present. The spread frontline springs with the
 * Bid% vs Ask% ratio; floating combat numbers come from the nearest
 * level on each side. Max 14 active entities, transform/opacity only,
 * paused offscreen and under prefers-reduced-motion. The arena stays
 * dark terminal (#07090C) in both themes for readability.
 */

const BID = "#10B981";
const ASK = "#EF4444";
const VIEW_KEY = "openflow-war-view";

/* ------------------------------------------------------------------ */
/* Pixel sprites (string matrices; '.' = transparent)                  */
/* Palette chars: K outline · P primary · D dark shade · L light       */
/* S steel/skin · W weapon · G gold · E eye · C crystal                */
/* ------------------------------------------------------------------ */

const FORTRESS = [
  ".......KK.......",
  "......KCCK......",
  ".....KCLLCK.....",
  ".....KCPPK......",
  "......KPPK......",
  ".......KK.......",
  "..KK..KPPK..KK..",
  ".KDDK.KPPK.KDDK.",
  ".KDDKKKPPKKKDDK.",
  ".KDDDDDDDDDDDDK.",
  "..KDKDKDKDKDK...",
  "..KDDDDDDDDDDK..",
  "..KDWWDDDDWWK...",
  "..KDDDDDDDDDDK..",
  "..KDDDKKKKDDDK..",
  "..KDDDK..KDDDK..",
  "..KDDDK..KDDDK..",
  ".KKDDDK..KDDDKK.",
  ".KDDDDK..KDDDDK.",
  "KKKKKKK..KKKKKKK",
];

const GOLEM = [
  "........KKKKKKKK........",
  "......KKPPPPPPPPKK......",
  ".....KPPPPPPPPPPPPK.....",
  "....KPPPKKEEKKEEKPPPK...",
  "....KPPPPPPPPPPPPPPK....",
  "...KKPPPPKKKKKKPPPPKK...",
  "..KDDKPPKPPPPPPKPPKDDK..",
  "..KDDKKPKPPGGPPKPKKDDK..",
  "..KDDK.KPPPPPPPPK.KDDK..",
  "..KDDK.KPPPPPPPPK.KDDK..",
  "..KSSK.KPPPPPPPPK.KSSK..",
  "..KSSK.KDDPPPPDDK.KSSK..",
  "...KK..KDDPPPPDDK..KK...",
  ".......KDDDDDDDDK.......",
  "......KDDDKKKKDDDK......",
  "......KDDDK..KDDDK......",
  ".....KDDDK....KDDDK.....",
  ".....KDDK......KDDK.....",
  "....KDDDK......KDDDK....",
  "....KDDK........KDDK....",
  "...KKKKK........KKKKK...",
  "...KDDDK........KDDDK...",
  "..KKKKKKK......KKKKKKK..",
  ".KKKKKKKK......KKKKKKKK.",
];

const MINION_A = [
  "....KKKKKK....",
  "...KPPPPPPK...",
  "..KPPPPPPPPK..",
  "..KPKKEEKPPK..",
  "..KPPPPPPPPK..",
  "...KSSSSSSK...",
  "..KPPPPPPPPK..",
  ".KPPPGPPPPPKW.",
  ".KPPPPPPPPKW..",
  "..KPPPPPPK.W..",
  "..KDDKKDDK....",
  "..KDK..KDK....",
  ".KDK....KDK...",
  ".KK......KK...",
];

const MINION_B = [
  "....KKKKKK....",
  "...KPPPPPPK...",
  "..KPPPPPPPPK..",
  "..KPKKEEKPPK..",
  "..KPPPPPPPPK..",
  "...KSSSSSSK...",
  "..KPPPPPPPPK..",
  ".KPPPGPPPPK.W.",
  ".KPPPPPPPPKW..",
  "..KPPPPPPKW...",
  "..KDDKKDDK....",
  "...KDKKDK.....",
  "....KDK.......",
  "...KK.KK......",
];

const WITCH = [
  ".......KK.......",
  "......KPPK......",
  ".....KPPPK......",
  "....KPPPPK......",
  "...KPPPPPPK.....",
  "..KKKKKKKKKK..W.",
  "....KSSSSK...KW.",
  "....KSEESK..KCW.",
  ".....KSSK..KCCW.",
  "...KKPPPPKK.KW..",
  "..KPPPPPPPPK.W..",
  "..KPPPGPPPPK....",
  "..KPPPPPPPPK....",
  ".KPPPPPPPPPPK...",
  ".KPPPPPPPPPPK...",
  "..KPPPPPPPPK....",
  "...KPPPPPPK.....",
  "....KKKKKK......",
];

const ORB = [".KKK.", "KCCCK", "KCLCK", "KCCCK", ".KKK."];

function paletteFor(primary: string): Record<string, string> {
  return {
    K: "#0a0f16",
    P: primary,
    D: primary === BID ? "#065f46" : "#7f1d1d",
    L: primary === BID ? "#6ee7b7" : "#fca5a5",
    S: "#cbd5e1",
    W: "#e2e8f0",
    G: "#fbbf24",
    E: "#ffffff",
    C: primary === BID ? "#34d399" : "#f87171",
  };
}

/** Matrix pixel renderer: horizontal runs of equal chars become one rect. */
function PixelSprite({
  rows,
  primary,
  px,
}: {
  rows: string[];
  primary: string;
  px: number;
}) {
  const palette = paletteFor(primary);
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === ".") {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      rects.push(
        <rect
          key={`${y}-${x}`}
          x={x * px}
          y={y * px}
          width={(end - x) * px}
          height={px}
          fill={palette[ch] ?? primary}
          shapeRendering="crispEdges"
        />,
      );
      x = end;
    }
  });
  return <g aria-hidden="true">{rects}</g>;
}

/* ------------------------------------------------------------------ */

interface Side {
  usd: number;
  maxLevelUsd: number;
  nearestUsd: number;
  bigLevels: number; // levels >= $25K
}

function sideStats(levels: { px: string; sz: string }[]): Side {
  let usd = 0;
  let maxLevelUsd = 0;
  let bigLevels = 0;
  levels.forEach((l, i) => {
    const v = parseFloat(l.px) * parseFloat(l.sz);
    if (!Number.isFinite(v)) return;
    usd += v;
    if (v > maxLevelUsd) maxLevelUsd = v;
    if (v >= 25_000) bigLevels += 1;
    void i;
  });
  const nearest = levels[0]
    ? parseFloat(levels[0].px) * parseFloat(levels[0].sz)
    : 0;
  return {
    usd,
    maxLevelUsd,
    nearestUsd: Number.isFinite(nearest) ? nearest : 0,
    bigLevels,
  };
}

function MinionKnight({
  color,
  flip,
  delay,
}: {
  color: string;
  flip?: boolean;
  delay: number;
}) {
  return (
    <g
      className={flip ? "war-minion-r" : "war-minion-l"}
      style={{ animationDelay: `${delay}s` }}
      aria-hidden="true"
    >
      <g transform={flip ? "scale(-1 1)" : undefined}>
        {/* pixel slash arc sweeping in front of the sword arm */}
        <g className="war-slash-arc" style={{ animationDelay: `${delay}s` }} shapeRendering="crispEdges" aria-hidden="true">
          <rect x="14" y="-34" width="5" height="5" fill="#ffffff" />
          <rect x="19" y="-28" width="5" height="5" fill={color} opacity="0.85" />
          <rect x="21" y="-21" width="5" height="5" fill={color} opacity="0.6" />
          <rect x="20" y="-14" width="4" height="4" fill="#fde68a" opacity="0.8" />
        </g>
        <g className="war-frame-a" style={{ animationDelay: `${delay}s` }}>
          <g transform="translate(-17.5 -35)">
            <PixelSprite rows={MINION_A} primary={color} px={2.5} />
          </g>
        </g>
        <g className="war-frame-b" style={{ animationDelay: `${delay}s` }}>
          <g transform="translate(-17.5 -35)">
            <PixelSprite rows={MINION_B} primary={color} px={2.5} />
          </g>
        </g>
      </g>
    </g>
  );
}

function WitchUnit({
  color,
  flip,
  delay = 0,
}: {
  color: string;
  flip?: boolean;
  delay?: number;
}) {
  return (
    <g
      className={flip ? "war-witch-cast-r" : "war-witch-cast-l"}
      style={{ animationDelay: `${delay}s` }}
      aria-hidden="true"
    >
      <g transform={flip ? "scale(-1 1)" : undefined}>
        <g transform="translate(-20 -45)">
          <PixelSprite rows={WITCH} primary={color} px={2.5} />
        </g>
        {/* charge glow swelling at the staff tip during windup */}
        <g className="war-cast-glow" style={{ animationDelay: `${delay}s` }} shapeRendering="crispEdges">
          <rect x="14" y="-31" width="7" height="7" fill={color} />
          <rect x="15.5" y="-29.5" width="4" height="4" fill="#ffffff" />
        </g>
      </g>
    </g>
  );
}

function WhaleGolem({
  color,
  flip,
  wallUsd,
  hpPct,
  delay = 0,
}: {
  color: string;
  flip?: boolean;
  wallUsd: number;
  hpPct: number;
  delay?: number;
}) {
  return (
    <g aria-hidden="true">
      {/* ground shockwave pixels bursting out on each slam */}
      <g className="war-shockwave" style={{ animationDelay: `${delay}s` }} shapeRendering="crispEdges">
        <rect x="-44" y="-4" width="16" height="4" fill={color} />
        <rect x="28" y="-4" width="16" height="4" fill={color} />
        <rect x="-34" y="-9" width="9" height="4" fill="#fde68a" />
        <rect x="25" y="-9" width="9" height="4" fill="#fde68a" />
      </g>
      <g
        className={flip ? "war-golem-slam-r" : "war-golem-slam-l"}
        style={{ animationDelay: `${delay}s` }}
      >
      <g transform={flip ? "scale(-1 1)" : undefined}>
        <g transform="translate(-36 -72)">
          <PixelSprite rows={GOLEM} primary={color} px={3} />
        </g>
      </g>
      </g>
      {/* retro pixel liquidity bar */}
      <g shapeRendering="crispEdges">
        <rect x="-30" y="-86" width="60" height="7" fill="#0a0f16" stroke="#334155" strokeWidth="1" />
        {Array.from({ length: 10 }, (_, i) => (
          <rect
            key={i}
            x={-28 + i * 6}
            y="-84"
            width="4"
            height="3"
            fill={i < Math.round(hpPct * 10) ? color : "#1e293b"}
          />
        ))}
      </g>
      <text
        x="0"
        y="-92"
        textAnchor="middle"
        fill={color}
        fontSize="11"
        fontWeight="700"
        className="font-mono"
      >
        {fmtUsd(wallUsd)}
      </text>
    </g>
  );
}

function PriceCounter({ symbol, price }: { symbol: string; price: number }) {
  const [shown, setShown] = useState(price);
  const [dir, setDir] = useState<1 | -1 | 0>(0);
  const fromRef = useRef(price);
  useEffect(() => {
    if (!(price > 0)) return;
    setDir(price > fromRef.current ? 1 : price < fromRef.current ? -1 : 0);
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(from + (price - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = price;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [price]);
  return (
    <span
      className={`font-mono text-[12px] font-bold tabular-nums transition-colors duration-300 ${
        dir > 0 ? "text-emerald-300" : dir < 0 ? "text-red-300" : "text-zinc-100"
      }`}
    >
      {symbol} {price > 0 ? fmtPrice(shown) : "—"}
    </span>
  );
}

export default function OrderbookWarArena({
  book,
  displayName,
  symbol,
  markPx,
}: {
  book: HlL2Book | null;
  displayName: string;
  symbol: string;
  markPx: number;
}) {
  const [warView, setWarView] = useState(true);
  const [inView, setInView] = useState(true);
  const arenaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      setWarView(window.localStorage.getItem(VIEW_KEY) !== "bar");
    } catch {
      /* default war view */
    }
  }, []);
  const setView = (war: boolean) => {
    setWarView(war);
    try {
      window.localStorage.setItem(VIEW_KEY, war ? "war" : "bar");
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const el = arenaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [warView]);

  const { bids, asks, bidShare } = useMemo(() => {
    if (!book) return { bids: sideStats([]), asks: sideStats([]), bidShare: 50 };
    const b = sideStats(book.levels[0]);
    const a = sideStats(book.levels[1]);
    const total = b.usd + a.usd;
    return { bids: b, asks: a, bidShare: total > 0 ? (b.usd / total) * 100 : 50 };
  }, [book]);

  const askShare = 100 - bidShare;
  /* Entity budget: 2 fortresses + 2 golems + 2 witches + <=6 minions
     + <=2 orbs = max 14 active entities. */
  const bidMinions = Math.max(1, Math.min(3, Math.round((bidShare / 100) * 5)));
  const askMinions = Math.max(1, Math.min(3, Math.round((askShare / 100) * 5)));
  const bidOrbs = bids.bigLevels > 0 ? 1 : 0;
  const askOrbs = asks.bigLevels > 0 ? 1 : 0;
  const frontlineX = 110 + (bidShare / 100) * 420; // viewBox 640 wide
  const wallTotal = bids.maxLevelUsd + asks.maxLevelUsd;
  const reduceMotion = useReducedMotion();
  const frontlineMV = useMotionValue(frontlineX);
  const frontlineSpring = useSpring(frontlineMV, { stiffness: 160, damping: 24 });
  useEffect(() => {
    frontlineMV.set(frontlineX);
  }, [frontlineMV, frontlineX]);
  const bidTerritoryWidth = useTransform(frontlineSpring, (v) => Math.max(0, v));
  const askTerritoryWidth = useTransform(frontlineSpring, (v) => Math.max(0, 640 - v));
  const idleFloat = reduceMotion
    ? { y: 0 }
    : { y: [0, -2.5, 0] };
  const idleTransition = (delay: number) => ({
    duration: 2.2,
    repeat: reduceMotion ? 0 : Infinity,
    ease: "easeInOut" as const,
    delay,
  });

  const toggle = (
    <div
      className="flex shrink-0 rounded-full border border-[#374151] bg-[#111827]/90 p-0.5"
      role="group"
      aria-label="Order book view"
    >
      {(
        [
          [true, "Pixel War"],
          [false, "Bar Only"],
        ] as const
      ).map(([war, label]) => (
        <button
          key={label}
          type="button"
          aria-pressed={warView === war}
          onClick={() => setView(war)}
          className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
            warView === war
              ? "bg-[#e5e7eb] text-[#111827]"
              : "text-[#9ca3af] hover:text-[#e5e7eb]"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (!warView) {
    return (
      <div className="flex min-w-0 items-center justify-between gap-3 px-4 pt-3">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          Pixel War Arena hidden
        </span>
        {toggle}
      </div>
    );
  }

  return (
    <div className="min-w-0 px-4 pt-3">
      {/* Toggle in its own row above the arena so nothing covers the canvas */}
      <div className="flex min-w-0 items-center justify-between gap-3 pb-2">
        <span className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          Orderbook War Arena
        </span>
        {toggle}
      </div>
      <div
        ref={arenaRef}
        className={`relative h-48 w-full min-w-0 overflow-hidden rounded-xl border border-[#1E293B] bg-[#07090C] sm:h-56 ${
          inView ? "" : "war-paused"
        }`}
        role="img"
        aria-label={`Pixel war arena for ${displayName}: bids ${fmtUsd(bids.usd)} (${bidShare.toFixed(0)}%) versus asks ${fmtUsd(asks.usd)} (${askShare.toFixed(0)}%), largest walls ${fmtUsd(bids.maxLevelUsd)} bid and ${fmtUsd(asks.maxLevelUsd)} ask`}
      >
        <div className="absolute inset-x-0 top-0 z-10 flex min-w-0 items-start justify-between gap-2 px-3 pt-2.5">
          <span className="whitespace-nowrap font-mono text-[10px] font-bold tabular-nums tracking-wider" style={{ color: BID }}>
            BIDS {fmtUsd(bids.usd)} · {bidShare.toFixed(0)}%
          </span>
          <span className="whitespace-nowrap font-mono text-[10px] font-bold tabular-nums tracking-wider" style={{ color: ASK }}>
            {askShare.toFixed(0)}% · {fmtUsd(asks.usd)} ASKS
          </span>
        </div>
        <svg viewBox="0 0 640 210" className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs>
            <radialGradient id="war-glow-bid" cx="0.12" cy="0.75" r="0.55">
              <stop offset="0%" stopColor={BID} stopOpacity="0.12" />
              <stop offset="100%" stopColor={BID} stopOpacity="0" />
            </radialGradient>
            <radialGradient id="war-glow-ask" cx="0.88" cy="0.75" r="0.55">
              <stop offset="0%" stopColor={ASK} stopOpacity="0.12" />
              <stop offset="100%" stopColor={ASK} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="war-frontline-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e4e4e7" stopOpacity="0" />
              <stop offset="35%" stopColor="#e4e4e7" stopOpacity="0.9" />
              <stop offset="75%" stopColor="#e4e4e7" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#e4e4e7" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="war-beam-glow-bid" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={BID} stopOpacity="0" />
              <stop offset="100%" stopColor={BID} stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id="war-beam-glow-ask" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={ASK} stopOpacity="0.35" />
              <stop offset="100%" stopColor={ASK} stopOpacity="0" />
            </linearGradient>
            <clipPath id="war-floor-clip">
              <rect x="0" y="140" width="640" height="70" />
            </clipPath>
          </defs>
          <rect x="0" y="0" width="640" height="210" fill="#07090C" />
          <rect x="0" y="0" width="640" height="210" fill="url(#war-glow-bid)" />
          <rect x="0" y="0" width="640" height="210" fill="url(#war-glow-ask)" />

          {/* 2.5D isometric tile floor, radial-faded into the dark bg */}
          <g
            clipPath="url(#war-floor-clip)"
            stroke="#161E2E"
            strokeWidth="1"
            style={{
              maskImage:
                "radial-gradient(ellipse 75% 65% at 50% 60%, #000 35%, transparent 90%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 75% 65% at 50% 60%, #000 35%, transparent 90%)",
            }}
          >
            {Array.from({ length: 17 }, (_, i) => (
              <line key={`a${i}`} x1={-160 + i * 56} y1="210" x2={-50 + i * 56} y2="140" />
            ))}
            {Array.from({ length: 17 }, (_, i) => (
              <line key={`b${i}`} x1={-50 + i * 56} y1="140" x2={-160 + i * 56 + 230} y2="210" opacity="0.7" />
            ))}
            {[140, 155, 172, 191, 210].map((y) => (
              <line key={y} x1="0" y1={y} x2="640" y2={y} />
            ))}
          </g>

          {/* territory tint follows the frontline spring */}
          <motion.rect
            x="0" y="140" height="70" fill={BID} opacity="0.05"
            style={{ width: bidTerritoryWidth }}
          />
          <motion.rect
            y="140" height="70" fill={ASK} opacity="0.05"
            style={{ x: frontlineSpring, width: askTerritoryWidth }}
          />

          {/* pixel fortresses + crystal cores at the outer edges */}
          <g transform="translate(8 76)">
            <PixelSprite rows={FORTRESS} primary={BID} px={3.4} />
          </g>
          <g transform="translate(632 76) scale(-1 1)">
            <PixelSprite rows={FORTRESS} primary={ASK} px={3.4} />
          </g>

          {/* whale golems in front of each fortress, living idle float */}
          {bids.maxLevelUsd > 0 && (
            <g transform="translate(126 182)">
              <motion.g animate={idleFloat} transition={idleTransition(0)}>
                <WhaleGolem
                  color={BID}
                  delay={0}
                  wallUsd={bids.maxLevelUsd}
                  hpPct={wallTotal > 0 ? bids.maxLevelUsd / wallTotal : 0.5}
                />
              </motion.g>
            </g>
          )}
          {asks.maxLevelUsd > 0 && (
            <g transform="translate(514 182)">
              <motion.g animate={idleFloat} transition={idleTransition(0.55)}>
                <WhaleGolem
                  color={ASK}
                  flip
                  delay={1.15}
                  wallUsd={asks.maxLevelUsd}
                  hpPct={wallTotal > 0 ? asks.maxLevelUsd / wallTotal : 0.5}
                />
              </motion.g>
            </g>
          )}

          {/* witches floating in the middle row behind the frontline */}
          <g transform="translate(198 104)">
            <motion.g animate={idleFloat} transition={idleTransition(0.3)}>
              <WitchUnit color={BID} delay={0} />
            </motion.g>
          </g>
          <g transform="translate(442 104)">
            <motion.g animate={idleFloat} transition={idleTransition(0.85)}>
              <WitchUnit color={ASK} flip delay={1.3} />
            </motion.g>
          </g>

          {/* pixel energy orbs with trails on >= $25K levels */}
          {bidOrbs > 0 && (
            <g className="war-orb-r" aria-hidden="true">
              <g transform="translate(216 70)" shapeRendering="crispEdges">
                <rect x="-34" y="5" width="14" height="2.5" fill={BID} opacity="0.18" />
                <rect x="-24" y="4.5" width="16" height="3" fill={BID} opacity="0.35" />
                <rect x="-14" y="4" width="12" height="3.5" fill={BID} opacity="0.55" />
                <PixelSprite rows={ORB} primary={BID} px={2.6} />
              </g>
            </g>
          )}
          {askOrbs > 0 && (
            <g className="war-orb-l" style={{ animationDelay: "1.3s" }} aria-hidden="true">
              <g transform="translate(424 70)" shapeRendering="crispEdges">
                <rect x="33" y="5" width="14" height="2.5" fill={ASK} opacity="0.18" />
                <rect x="21" y="4.5" width="16" height="3" fill={ASK} opacity="0.35" />
                <rect x="15" y="4" width="12" height="3.5" fill={ASK} opacity="0.55" />
                <PixelSprite rows={ORB} primary={ASK} px={2.6} />
              </g>
            </g>
          )}

          {/* orb impact bursts where the projectiles land */}
          {bidOrbs > 0 && (
            <g transform="translate(462 96)" aria-hidden="true">
              <g className="war-impact" shapeRendering="crispEdges">
                <rect x="-4" y="-4" width="8" height="8" fill="#ffffff" />
                <rect x="-16" y="-2" width="7" height="4" fill={BID} />
                <rect x="9" y="-2" width="7" height="4" fill={BID} />
                <rect x="-2" y="-16" width="4" height="7" fill="#fde68a" />
                <rect x="-2" y="9" width="4" height="7" fill="#fde68a" />
                <rect x="-13" y="-13" width="5" height="5" fill={BID} opacity="0.8" />
                <rect x="8" y="-13" width="5" height="5" fill={BID} opacity="0.8" />
                <rect x="-13" y="8" width="5" height="5" fill="#f59e0b" opacity="0.8" />
                <rect x="8" y="8" width="5" height="5" fill="#f59e0b" opacity="0.8" />
              </g>
            </g>
          )}
          {askOrbs > 0 && (
            <g transform="translate(178 96)" aria-hidden="true">
              <g className="war-impact" style={{ animationDelay: "1.3s" }} shapeRendering="crispEdges">
                <rect x="-4" y="-4" width="8" height="8" fill="#ffffff" />
                <rect x="-16" y="-2" width="7" height="4" fill={ASK} />
                <rect x="9" y="-2" width="7" height="4" fill={ASK} />
                <rect x="-2" y="-16" width="4" height="7" fill="#fde68a" />
                <rect x="-2" y="9" width="4" height="7" fill="#fde68a" />
                <rect x="-13" y="-13" width="5" height="5" fill={ASK} opacity="0.8" />
                <rect x="8" y="-13" width="5" height="5" fill={ASK} opacity="0.8" />
                <rect x="-13" y="8" width="5" height="5" fill="#f59e0b" opacity="0.8" />
                <rect x="8" y="8" width="5" height="5" fill="#f59e0b" opacity="0.8" />
              </g>
            </g>
          )}

          {/* minion knights marching into the centre clash zone */}
          {Array.from({ length: bidMinions }, (_, i) => (
            <g key={`bm${i}`} transform={`translate(${228 + i * 10} ${178 + (i % 2) * 13})`}>
              <MinionKnight color={BID} delay={i * 0.5} />
            </g>
          ))}
          {Array.from({ length: askMinions }, (_, i) => (
            <g key={`am${i}`} transform={`translate(${412 - i * 10} ${178 + (i % 2) * 13})`}>
              <MinionKnight color={ASK} flip delay={i * 0.5 + 0.25} />
            </g>
          ))}

          {/* glowing frontline energy beam on the spread, spring-driven */}
          <motion.g style={{ x: frontlineSpring }} aria-hidden="true">
            <rect x="-9" y="42" width="8" height="146" fill="url(#war-beam-glow-bid)" />
            <rect x="1" y="42" width="8" height="146" fill="url(#war-beam-glow-ask)" />
            <rect x="-0.75" y="42" width="1.5" height="146" fill="url(#war-frontline-beam)" />
            <g className="war-sparks" shapeRendering="crispEdges">
              <rect x="-3" y="146" width="6" height="6" fill="#fbbf24" />
              <rect x="-14" y="136" width="4" height="4" fill="#fde68a" />
              <rect x="10" y="138" width="4" height="4" fill="#fde68a" />
              <rect x="-10" y="160" width="4" height="4" fill="#f59e0b" />
              <rect x="7" y="162" width="4" height="4" fill="#f59e0b" />
              <rect x="-2" y="128" width="4" height="4" fill="#ffffff" />
            </g>
            {/* floating combat numbers from the nearest levels */}
            {bids.nearestUsd > 0 && (
              <text x="14" y="112" fill={BID} fontSize="12" fontWeight="700" className="war-float font-mono">
                -{fmtUsd(bids.nearestUsd)}
              </text>
            )}
            {asks.nearestUsd > 0 && (
              <text x="-14" y="94" textAnchor="end" fill={ASK} fontSize="12" fontWeight="700" className="war-float font-mono" style={{ animationDelay: "1.1s" }}>
                -{fmtUsd(asks.nearestUsd)}
              </text>
            )}
          </motion.g>
        </svg>
      </div>
      {/* Live price capsule sits just below the arena floor so the
          combat zone stays fully visible and uncluttered */}
      <div className="pointer-events-none relative z-10 -mt-3 flex justify-center">
        <span className="rounded-full border border-[#1E293B] bg-[#07090C] px-3.5 py-1 shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
          <PriceCounter symbol={symbol} price={markPx} />
        </span>
      </div>
    </div>
  );
}
