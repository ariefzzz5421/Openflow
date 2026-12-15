"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen } from "lucide-react";
import {
  fmtPrice,
  fmtUsd,
  type HlBookLevel,
  type HlL2Book,
} from "@/lib/hyperliquid";

/**
 * Fighting order book: a bid-vs-ask tug-of-war clash bar on top, then
 * each price level as a segmented value block whose width tracks its
 * USD size. Whale walls glow; blocks flash when their level changes.
 */

const BID = "#10B981";
const ASK = "#EF4444";

interface Level {
  side: "bid" | "ask";
  px: number;
  sz: number;
  usd: number;
  n: number;
}

function toLevels(levels: HlBookLevel[], side: "bid" | "ask"): Level[] {
  return levels.slice(0, 10).map((l) => {
    const px = parseFloat(l.px);
    const sz = parseFloat(l.sz);
    return { side, px, sz, usd: px * sz, n: l.n };
  });
}

function LevelBlock({
  level,
  maxUsd,
  flash,
  displayName,
}: {
  level: Level;
  maxUsd: number;
  flash: boolean;
  displayName: string;
}) {
  const color = level.side === "bid" ? BID : ASK;
  const widthPct = maxUsd > 0 ? 16 + 84 * (level.usd / maxUsd) : 16;
  const whale = maxUsd > 0 && level.usd >= maxUsd * 0.6;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: level.side === "bid" ? -14 : 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="flex min-w-0 items-center gap-2"
    >
      <span
        className="w-[76px] shrink-0 font-mono text-[12px] tabular-nums"
        style={{ color }}
      >
        {fmtPrice(level.px)}
      </span>
      <div className="min-w-0 flex-1">
        <motion.div
          initial={false}
          animate={{
            width: `${widthPct}%`,
            boxShadow: flash
              ? `0 0 0 1px ${color}, 0 0 22px ${color}AA`
              : whale
                ? `0 0 0 1px ${color}99, 0 0 14px ${color}55`
                : `0 0 0 1px ${color}33`,
            backgroundColor: flash ? `${color}59` : `${color}26`,
          }}
          transition={{ type: "spring", stiffness: 220, damping: 26 }}
          className="flex h-7 min-w-[92px] items-center justify-between gap-2 overflow-hidden rounded-md px-2"
          title={`${fmtPrice(level.px)} · ${level.sz.toLocaleString("en-US")} ${displayName} · ${level.n} orders`}
        >
          <span className="whitespace-nowrap font-mono text-[12px] font-bold tabular-nums text-zinc-50">
            {fmtUsd(level.usd)}
          </span>
          <span className="hidden whitespace-nowrap font-mono text-[10px] tabular-nums text-zinc-400 min-[420px]:inline">
            {level.sz.toLocaleString("en-US", { maximumFractionDigits: 4 })}
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default function FightingOrderbook({
  book,
  displayName,
}: {
  book: HlL2Book | null;
  displayName: string;
}) {
  const { bids, asks, spreadPct, bidUsd, askUsd } = useMemo(() => {
    if (!book) {
      return { bids: [] as Level[], asks: [] as Level[], spreadPct: null as number | null, bidUsd: 0, askUsd: 0 };
    }
    const [bidLevels, askLevels] = book.levels;
    const sum = (ls: HlBookLevel[]) =>
      ls.reduce((acc, l) => acc + parseFloat(l.px) * parseFloat(l.sz), 0);
    let spread: number | null = null;
    if (bidLevels.length > 0 && askLevels.length > 0) {
      const bestBid = parseFloat(bidLevels[0].px);
      const bestAsk = parseFloat(askLevels[0].px);
      const mid = (bestBid + bestAsk) / 2;
      if (mid > 0) spread = ((bestAsk - bestBid) / mid) * 100;
    }
    return {
      bids: toLevels(bidLevels, "bid"),
      asks: toLevels(askLevels, "ask"),
      spreadPct: spread,
      bidUsd: sum(bidLevels),
      askUsd: sum(askLevels),
    };
  }, [book]);

  const total = bidUsd + askUsd;
  const bidShare = total > 0 ? (bidUsd / total) * 100 : 50;
  const askShare = 100 - bidShare;
  const maxUsd = Math.max(0, ...bids.map((l) => l.usd), ...asks.map((l) => l.usd));

  /* Flash blocks whose size changed since the previous poll. */
  const prevRef = useRef<Map<string, number>>(new Map());
  const [flashing, setFlashing] = useState<Set<string>>(new Set());
  useEffect(() => {
    const next = new Map<string, number>();
    const changed = new Set<string>();
    for (const l of [...bids, ...asks]) {
      const key = `${l.side}-${l.px}`;
      next.set(key, l.usd);
      const prev = prevRef.current.get(key);
      if (prev !== undefined && Math.abs(prev - l.usd) > 0.01) changed.add(key);
    }
    prevRef.current = next;
    if (changed.size === 0) return;
    setFlashing(changed);
    const id = window.setTimeout(() => setFlashing(new Set()), 650);
    return () => window.clearTimeout(id);
  }, [bids, asks]);

  const rows = (levels: Level[]) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <AnimatePresence initial={false}>
        {levels.map((l) => (
          <LevelBlock
            key={`${l.side}-${l.px}`}
            level={l}
            maxUsd={maxUsd}
            flash={flashing.has(`${l.side}-${l.px}`)}
            displayName={displayName}
          />
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <section aria-label="Order book" className="min-w-0 p-4">
      <h3 className="flex min-w-0 items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider text-zinc-300">
        <span className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-sky-400" aria-hidden="true" />
          Order Book
        </span>
        {spreadPct !== null && (
          <span className="font-mono text-[11px] font-medium normal-case tabular-nums tracking-normal text-zinc-400">
            Spread {spreadPct.toFixed(3)}%
          </span>
        )}
      </h3>

      {/* Bid–ask tug-of-war clash bar */}
      <div className="mt-3 min-w-0">
        <div
          className="relative flex h-9 w-full min-w-0 gap-1"
          role="img"
          aria-label={`Bid depth ${fmtUsd(bidUsd)} (${bidShare.toFixed(1)}%), ask depth ${fmtUsd(askUsd)} (${askShare.toFixed(1)}%)`}
        >
          <motion.div
            initial={false}
            animate={{ width: `${bidShare}%` }}
            transition={{ type: "spring", stiffness: 140, damping: 22 }}
            className="flex min-w-0 items-center justify-start overflow-hidden rounded-md px-2 font-mono text-[11px] font-bold tabular-nums text-white"
            style={{ backgroundColor: `${BID}B3` }}
          >
            {bidShare >= 18 && (
              <span className="whitespace-nowrap">
                BIDS {fmtUsd(bidUsd)} · {bidShare.toFixed(0)}%
              </span>
            )}
          </motion.div>
          <motion.div
            initial={false}
            animate={{ width: `${askShare}%` }}
            transition={{ type: "spring", stiffness: 140, damping: 22 }}
            className="flex min-w-0 items-center justify-end overflow-hidden rounded-md px-2 font-mono text-[11px] font-bold tabular-nums text-white"
            style={{ backgroundColor: `${ASK}B3` }}
          >
            {askShare >= 18 && (
              <span className="whitespace-nowrap">
                {askShare.toFixed(0)}% · {fmtUsd(askUsd)} ASKS
              </span>
            )}
          </motion.div>
          {/* Energy flash at the spread meeting point */}
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{ left: `calc(${bidShare}% - 5px)` }}
            transition={{ type: "spring", stiffness: 140, damping: 22 }}
            className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white"
            style={{ boxShadow: "0 0 14px 4px rgba(255,255,255,0.65)" }}
          >
            <span className="absolute inset-0 animate-ping rounded-full bg-white/70" />
          </motion.span>
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-zinc-500">
          <span>
            Bids {bidShare < 18 ? `${fmtUsd(bidUsd)} · ${bidShare.toFixed(0)}%` : fmtUsd(bidUsd)}
          </span>
          <span>
            Asks {askShare < 18 ? `${askShare.toFixed(0)}% · ${fmtUsd(askUsd)}` : fmtUsd(askUsd)}
          </span>
        </div>
      </div>

      {/* Segmented value blocks: asks above the spread, bids below */}
      <div className="mt-4 min-w-0">
        <div className="flex min-w-0 justify-between pb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
          <span className="w-[76px] shrink-0">Price</span>
          <span>Value blocks (USD) · Size ({displayName})</span>
        </div>
        {rows([...asks].reverse())}
        <div className="my-2 border-t border-dashed border-[var(--of-border)]" aria-hidden="true" />
        {rows(bids)}
        {asks.length === 0 && bids.length === 0 && (
          <p className="py-3 text-center font-sans text-xs text-zinc-600">
            Loading book…
          </p>
        )}
      </div>
    </section>
  );
}
