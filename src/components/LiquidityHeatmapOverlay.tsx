"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Shield, Zap } from "lucide-react";
import { fmtUsd, type HlCandle, type HlL2Book } from "@/lib/hyperliquid";

/**
 * Per-bar liquidity, painted INSIDE each candle/bar column — no
 * horizontal bands or floating labels crossing the chart.
 *
 * For every visible bar, the current L2 book levels whose price falls
 * inside that bar's high–low range are bucketed into small price cells
 * stacked within the bar's own width: emerald cells = bid depth, red
 * cells = ask depth, opacity scaled by USD. Bars whose range contains
 * no current book levels stay clean. This is the CURRENT book mapped
 * onto bars by price (labelled as such in the legend) — historical
 * per-bar orderbook depth is not available from the public API.
 *
 * Read-only consumer of the same book as the Order Book below; that
 * component and the Pixel War arena are untouched. pointer-events-none
 * throughout, so crosshair / pan / zoom stay fully interactive.
 */

const CELL_PX = 6;
const WHALE_USD = 100_000;

interface Cell {
  key: string;
  side: "bid" | "ask";
  x: number;
  y: number;
  w: number;
  usd: number;
}

interface Frame {
  cells: Cell[];
  live: { x: number; w: number; top: number; height: number } | null;
  whale: { x: number; y: number; side: "bid" | "ask"; usd: number } | null;
  mark: { x: number; y: number } | null;
  bidUsd: number;
  askUsd: number;
}

const EMPTY: Frame = { cells: [], live: null, whale: null, mark: null, bidUsd: 0, askUsd: 0 };

export default function LiquidityHeatmapOverlay({
  book,
  markPx,
  candles,
  priceToY,
  timeToX,
  barSpacing,
}: {
  book: HlL2Book | null;
  markPx: number;
  candles: HlCandle[];
  /** Chart series price → pixel coordinate (null before first data). */
  priceToY: (px: number) => number | null;
  /** Candle open time (seconds) → pixel coordinate. */
  timeToX: (tSec: number) => number | null;
  /** Current bar spacing in pixels. */
  barSpacing: () => number;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const projRef = useRef({ priceToY, timeToX, barSpacing });
  projRef.current = { priceToY, timeToX, barSpacing };
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [frame, setFrame] = useState<Frame>(EMPTY);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const levels = useMemo(() => {
    if (!book) return [];
    const out: { side: "bid" | "ask"; px: number; usd: number }[] = [];
    book.levels[0].forEach((l) => {
      const px = parseFloat(l.px);
      out.push({ side: "bid", px, usd: px * parseFloat(l.sz) });
    });
    book.levels[1].forEach((l) => {
      const px = parseFloat(l.px);
      out.push({ side: "ask", px, usd: px * parseFloat(l.sz) });
    });
    return out.filter((l) => Number.isFinite(l.px) && l.usd > 0);
  }, [book]);

  /* Re-project on every frame while mounted: pan, wheel/pinch zoom and
     price-axis drags move both scales, and only some fire chart events.
     State updates only when the projected frame actually changes. */
  useEffect(() => {
    if (levels.length === 0 || candles.length === 0 || size.w === 0) {
      setFrame(EMPTY);
      return;
    }
    let raf = 0;
    let lastSig = "";
    const project = () => {
      raf = requestAnimationFrame(project);
      const { priceToY: toY, timeToX: toX, barSpacing: spacing } = projRef.current;
      const w = Math.max(3, Math.min(spacing() * 0.72, 16));
      const cells: Cell[] = [];
      const holder: {
        live: { x: number; w: number; top: number; height: number } | null;
        mark: { x: number; y: number } | null;
      } = { live: null, mark: null };

      candles.forEach((c, i) => {
        const x = toX(Math.floor(c.t / 1000));
        if (x === null || x < -w || x > size.w + w) return;
        const hi = parseFloat(c.h);
        const lo = parseFloat(c.l);
        const yHi = toY(hi);
        const yLo = toY(lo);
        if (yHi === null || yLo === null) return;
        const isLive = i === candles.length - 1;
        if (isLive) {
          holder.live = { x: x - w / 2, w, top: yHi, height: Math.max(2, yLo - yHi) };
          if (markPx > 0) {
            const my = toY(markPx);
            if (my !== null) holder.mark = { x, y: my };
          }
        }
        /* Bucket this bar's in-range book levels into price cells. */
        const buckets = new Map<string, Cell>();
        for (const l of levels) {
          if (l.px < lo || l.px > hi) continue;
          const y = toY(l.px);
          if (y === null) continue;
          const bin = Math.floor(y / CELL_PX);
          const key = `${i}-${l.side}-${bin}`;
          const existing = buckets.get(key);
          if (existing) existing.usd += l.usd;
          else
            buckets.set(key, {
              key,
              side: l.side,
              x: x - w / 2,
              y: bin * CELL_PX,
              w,
              usd: l.usd,
            });
        }
        cells.push(...buckets.values());
      });

      /* Whale marker: single largest level, tiny icon at the live bar's
         right edge at that level's price — the only marker outside a bar. */
      let whale: { x: number; y: number; side: "bid" | "ask"; usd: number } | null = null;
      const top = levels.reduce((a, b) => (b.usd > a.usd ? b : a), levels[0]);
      const live = holder.live;
      const mark = holder.mark;
      if (top && top.usd >= WHALE_USD && live) {
        const y = toY(top.px);
        if (y !== null && y >= 0 && y <= size.h) {
          whale = { x: live.x + live.w + 2, y, side: top.side, usd: top.usd };
        }
      }

      const bidUsd = levels.filter((l) => l.side === "bid").reduce((s, l) => s + l.usd, 0);
      const askUsd = levels.filter((l) => l.side === "ask").reduce((s, l) => s + l.usd, 0);
      const next: Frame = { cells, live, whale, mark, bidUsd, askUsd };
      const sig =
        cells.map((c) => `${c.key}:${Math.round(c.x)},${c.y},${Math.round(c.usd)}`).join("|") +
        `#${live ? `${Math.round(live.x)},${Math.round(live.top)},${Math.round(live.height)}` : "x"}` +
        `#${whale ? `${Math.round(whale.x)},${Math.round(whale.y)}` : "x"}` +
        `#${mark ? `${Math.round(mark.x)},${Math.round(mark.y)}` : "x"}`;
      if (sig !== lastSig) {
        lastSig = sig;
        setFrame(next);
      }
    };
    raf = requestAnimationFrame(project);
    return () => cancelAnimationFrame(raf);
  }, [levels, candles, size.w, size.h, markPx]);

  const maxUsd = frame.cells.reduce((m, c) => Math.max(m, c.usd), 0);

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 overflow-hidden"
      role="img"
      aria-label={`Per-bar liquidity: current book depth inside each bar, bids ${fmtUsd(frame.bidUsd)}, asks ${fmtUsd(frame.askUsd)}`}
    >
      {/* Live bar column highlight */}
      {frame.live && (
        <div
          aria-hidden="true"
          className="absolute rounded-[2px] border border-cyan-400/50"
          style={{
            left: frame.live.x - 1,
            top: frame.live.top - 1,
            width: frame.live.w + 2,
            height: frame.live.height + 2,
          }}
        />
      )}
      {/* Depth cells inside each bar */}
      {frame.cells.map((cell) => {
        const ratio = maxUsd > 0 ? Math.sqrt(cell.usd / maxUsd) : 0;
        const rgb = cell.side === "bid" ? "16,185,129" : "239,68,68";
        return (
          <div
            key={cell.key}
            aria-hidden="true"
            className="absolute rounded-[1px]"
            style={{
              left: cell.x,
              top: cell.y,
              width: cell.w,
              height: CELL_PX - 1,
              backgroundColor: `rgba(${rgb},${(0.35 + 0.6 * ratio).toFixed(3)})`,
              boxShadow:
                cell.usd >= WHALE_USD ? `0 0 6px rgba(${rgb},0.8)` : undefined,
            }}
          />
        );
      })}
      {/* Absorption pulse on the live bar at mark price */}
      {frame.mark && (
        <motion.span
          aria-hidden="true"
          className="absolute text-amber-300"
          style={{ left: frame.mark.x - 5, top: frame.mark.y - 5 }}
          animate={{ scale: [1, 1.4, 1], opacity: [1, 0.4, 1] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
        >
          <Zap className="h-2.5 w-2.5 fill-amber-300" />
        </motion.span>
      )}
      {/* Whale wall marker at the live bar's edge */}
      {frame.whale && (
        <span
          aria-hidden="true"
          title={`Whale ${frame.whale.side} wall ${fmtUsd(frame.whale.usd)}`}
          className={`absolute ${frame.whale.side === "bid" ? "text-emerald-300" : "text-red-300"}`}
          style={{ left: frame.whale.x, top: frame.whale.y - 5 }}
        >
          <Shield className="h-2.5 w-2.5" />
        </span>
      )}
    </div>
  );
}
