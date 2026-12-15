"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { fmtUsd, type HlL2Book } from "@/lib/hyperliquid";

/**
 * Orderbook War Arena: a 2D SVG battlefield above the value blocks,
 * driven by live bid vs ask depth. Minions charge the frontline,
 * witches lob energy orbs when medium/large levels (>= $25K) appear,
 * and a whale titan shield dome guards any side holding a > $100K wall.
 * Entity count is capped (<= 16) and animation is CSS transform/opacity
 * only, paused offscreen and under prefers-reduced-motion.
 */

const BID = "#10B981";
const ASK = "#EF4444";
const VIEW_KEY = "openflow-war-view";

interface Side {
  usd: number;
  maxLevelUsd: number;
  bigLevels: number; // levels >= $25K
}

function sideStats(levels: { px: string; sz: string }[]): Side {
  let usd = 0;
  let maxLevelUsd = 0;
  let bigLevels = 0;
  for (const l of levels) {
    const v = parseFloat(l.px) * parseFloat(l.sz);
    if (!Number.isFinite(v)) continue;
    usd += v;
    if (v > maxLevelUsd) maxLevelUsd = v;
    if (v >= 25_000) bigLevels += 1;
  }
  return { usd, maxLevelUsd, bigLevels };
}

function Minion({ color, flip, delay, lane }: { color: string; flip?: boolean; delay: number; lane: number }) {
  return (
    <g
      className={flip ? "war-minion-r" : "war-minion-l"}
      style={{ animationDelay: `${delay}s` }}
      transform={`translate(0 ${lane})`}
      aria-hidden="true"
    >
      <g transform={flip ? "scale(-1 1)" : undefined}>
        {/* hood/helm body */}
        <path d="M0 -14 L7 -4 L6 6 L-6 6 L-7 -4 Z" fill={color} opacity="0.92" />
        <circle cx="0" cy="-9" r="4.4" fill="#0B0F14" opacity="0.55" />
        <circle cx="-1.6" cy="-9" r="1" fill="#fff" />
        <circle cx="1.8" cy="-9" r="1" fill="#fff" />
        {/* sword arm, slashing */}
        <g className="war-slash" style={{ animationDelay: `${delay}s` }}>
          <line x1="5" y1="-2" x2="13" y2="-9" stroke="#e4e4e7" strokeWidth="2" strokeLinecap="round" />
        </g>
        {/* legs */}
        <line x1="-3" y1="6" x2="-5" y2="12" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
        <line x1="3" y1="6" x2="5" y2="12" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Witch({ color, flip, delay, y }: { color: string; flip?: boolean; delay: number; y: number }) {
  return (
    <g className="war-witch" style={{ animationDelay: `${delay}s` }} transform={`translate(0 ${y})`} aria-hidden="true">
      <g transform={flip ? "scale(-1 1)" : undefined}>
        {/* robe */}
        <path d="M0 -10 L8 12 L-8 12 Z" fill={color} opacity="0.85" />
        {/* pointed hat */}
        <path d="M-7 -10 L2 -26 L7 -10 Z" fill={color} />
        <ellipse cx="0" cy="-10" rx="9" ry="2.2" fill={color} opacity="0.8" />
        <circle cx="0" cy="-6" r="3.6" fill="#fde68a" opacity="0.9" />
        {/* staff with glowing orb */}
        <line x1="7" y1="8" x2="12" y2="-14" stroke="#a1a1aa" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="12.5" cy="-16" r="3.4" fill={color} className="war-orb-glow" />
      </g>
    </g>
  );
}

function CrystalCore({ color, flip, shieldPct }: { color: string; flip?: boolean; shieldPct: number }) {
  return (
    <g transform={flip ? "scale(-1 1)" : undefined} aria-hidden="true">
      <path d="M0 -34 L14 -8 L8 26 L-8 26 L-14 -8 Z" fill={color} opacity="0.28" />
      <path d="M0 -26 L9 -6 L5 20 L-5 20 L-9 -6 Z" fill={color} opacity="0.75" className="war-core" />
      <path d="M0 -26 L0 20" stroke="#fff" strokeWidth="1" opacity="0.35" />
      {/* shield energy bar */}
      <rect x="-18" y="32" width="36" height="4" rx="2" fill="#3f3f46" opacity="0.6" />
      <rect x="-18" y="32" width={36 * Math.min(1, shieldPct)} height="4" rx="2" fill={color} />
    </g>
  );
}

export default function OrderbookWarArena({
  book,
  displayName,
}: {
  book: HlL2Book | null;
  displayName: string;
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

  /* Pause animation offscreen. */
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
  /* Entity budget: max 16 total. Minions scale with side share. */
  const bidMinions = Math.max(1, Math.round((bidShare / 100) * 6));
  const askMinions = Math.max(1, Math.round((askShare / 100) * 6));
  const bidOrbs = Math.min(2, bids.bigLevels);
  const askOrbs = Math.min(2, asks.bigLevels);
  const frontlineX = 60 + (bidShare / 100) * 480; // viewBox 600 wide, cores at edges

  const toggle = (
    <div
      className="flex shrink-0 rounded-full border border-zinc-500/25 bg-zinc-500/10 p-0.5"
      role="group"
      aria-label="Order book view"
    >
      {(
        [
          [true, "War View"],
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
              ? "bg-zinc-100 text-zinc-900"
              : "text-zinc-400 hover:text-zinc-100"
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
          Orderbook War Arena hidden
        </span>
        {toggle}
      </div>
    );
  }

  return (
    <div className="min-w-0 px-4 pt-3">
      <div
        ref={arenaRef}
        className={`relative h-48 w-full min-w-0 overflow-hidden rounded-xl border border-[var(--of-border)] bg-[var(--of-arena)] sm:h-56 ${
          inView ? "" : "war-paused"
        }`}
        role="img"
        aria-label={`Orderbook war arena for ${displayName}: bids ${fmtUsd(bids.usd)} (${bidShare.toFixed(0)}%) versus asks ${fmtUsd(asks.usd)} (${askShare.toFixed(0)}%)`}
      >
        {/* side labels + toggle */}
        <div className="absolute inset-x-0 top-0 z-10 flex min-w-0 items-start justify-between gap-2 p-2.5">
          <span className="font-mono text-[10px] font-bold tabular-nums tracking-wider" style={{ color: BID }}>
            BIDS {fmtUsd(bids.usd)} · {bidShare.toFixed(0)}%
          </span>
          {toggle}
          <span className="font-mono text-[10px] font-bold tabular-nums tracking-wider" style={{ color: ASK }}>
            {askShare.toFixed(0)}% · {fmtUsd(asks.usd)} ASKS
          </span>
        </div>

        <svg viewBox="0 0 600 224" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {/* ground grid */}
          {Array.from({ length: 11 }, (_, i) => (
            <line key={i} x1={i * 60} y1="176" x2={i * 60 - 30} y2="224" stroke="currentColor" strokeWidth="1" opacity="0.07" className="text-zinc-100" />
          ))}
          <line x1="0" y1="176" x2="600" y2="176" stroke="currentColor" strokeWidth="1" opacity="0.14" className="text-zinc-100" />
          {/* territory tint follows the frontline */}
          <motion.rect
            initial={false}
            animate={{ width: frontlineX }}
            transition={{ type: "spring", stiffness: 90, damping: 20 }}
            x="0" y="0" height="224" fill={BID} opacity="0.055"
          />
          <motion.rect
            initial={false}
            animate={{ x: frontlineX, width: 600 - frontlineX }}
            transition={{ type: "spring", stiffness: 90, damping: 20 }}
            y="0" height="224" fill={ASK} opacity="0.055"
          />

          {/* crystal cores */}
          <g transform="translate(42 118)">
            <CrystalCore color={BID} shieldPct={bidShare / 100} />
          </g>
          <g transform="translate(558 118)">
            <CrystalCore color={ASK} flip shieldPct={askShare / 100} />
          </g>

          {/* whale titan shield domes */}
          {bids.maxLevelUsd > 100_000 && (
            <g aria-hidden="true">
              <path d="M78 176 A52 52 0 0 1 182 176" fill={BID} opacity="0.1" stroke={BID} strokeWidth="1.6" strokeDasharray="5 4" className="war-dome" />
              <text x="130" y="112" textAnchor="middle" fill={BID} fontSize="11" fontWeight="700" className="font-mono">
                {fmtUsd(bids.maxLevelUsd)}
              </text>
            </g>
          )}
          {asks.maxLevelUsd > 100_000 && (
            <g aria-hidden="true">
              <path d="M418 176 A52 52 0 0 1 522 176" fill={ASK} opacity="0.1" stroke={ASK} strokeWidth="1.6" strokeDasharray="5 4" className="war-dome" />
              <text x="470" y="112" textAnchor="middle" fill={ASK} fontSize="11" fontWeight="700" className="font-mono">
                {fmtUsd(asks.maxLevelUsd)}
              </text>
            </g>
          )}

          {/* witches behind the frontline */}
          <g transform="translate(118 92)">
            <Witch color={BID} delay={0} y={0} />
          </g>
          <g transform="translate(482 92)">
            <Witch color={ASK} flip delay={0.7} y={0} />
          </g>

          {/* energy orbs on >= $25K levels */}
          {Array.from({ length: bidOrbs }, (_, i) => (
            <g key={`bo${i}`} className="war-orb-r" style={{ animationDelay: `${i * 1.15}s` }} aria-hidden="true">
              <circle cx="132" cy="76" r="5" fill={BID} className="war-orb-glow" />
              <line x1="132" y1="76" x2="104" y2="82" stroke={BID} strokeWidth="2.4" opacity="0.45" strokeLinecap="round" />
            </g>
          ))}
          {Array.from({ length: askOrbs }, (_, i) => (
            <g key={`ao${i}`} className="war-orb-l" style={{ animationDelay: `${0.55 + i * 1.15}s` }} aria-hidden="true">
              <circle cx="468" cy="76" r="5" fill={ASK} className="war-orb-glow" />
              <line x1="468" y1="76" x2="496" y2="82" stroke={ASK} strokeWidth="2.4" opacity="0.45" strokeLinecap="round" />
            </g>
          ))}

          {/* minions charging the frontline */}
          {Array.from({ length: bidMinions }, (_, i) => (
            <g key={`bm${i}`} transform={`translate(${120 + i * 10} ${148 + (i % 3) * 12})`}>
              <Minion color={BID} delay={i * 0.45} lane={0} />
            </g>
          ))}
          {Array.from({ length: askMinions }, (_, i) => (
            <g key={`am${i}`} transform={`translate(${480 - i * 10} ${148 + (i % 3) * 12})`}>
              <Minion color={ASK} flip delay={i * 0.45 + 0.2} lane={0} />
            </g>
          ))}

          {/* spread clash line at the dynamic frontline */}
          <motion.g
            initial={false}
            animate={{ x: frontlineX }}
            transition={{ type: "spring", stiffness: 90, damping: 20 }}
            aria-hidden="true"
          >
            <line x1="0" y1="52" x2="0" y2="184" stroke="#fff" strokeWidth="1" strokeDasharray="3 5" opacity="0.4" />
            <circle cx="0" cy="128" r="7" fill="#fff" opacity="0.9" className="war-clash" />
            <circle cx="0" cy="128" r="15" fill="none" stroke="#fbbf24" strokeWidth="1.6" opacity="0.7" className="war-clash-ring" />
          </motion.g>

          {/* floating combat text from the biggest walls */}
          {bids.maxLevelUsd > 0 && (
            <text x={frontlineX + 16} y="104" fill={BID} fontSize="12" fontWeight="700" className="war-float font-mono" aria-hidden="true">
              -{fmtUsd(bids.maxLevelUsd)}
            </text>
          )}
          {asks.maxLevelUsd > 0 && (
            <text x={frontlineX - 16} y="88" textAnchor="end" fill={ASK} fontSize="12" fontWeight="700" className="war-float font-mono" style={{ animationDelay: "1.1s" }} aria-hidden="true">
              -{fmtUsd(asks.maxLevelUsd)}
            </text>
          )}
        </svg>
      </div>
    </div>
  );
}
