"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Anchor, Layers, Shield, Zap } from "lucide-react";
import { fmtPrice, fmtUsd, type HlL2Book } from "@/lib/hyperliquid";

/**
 * Orderbook liquidity heatmap painted over the right side of the price
 * chart. Consumes the same L2 book as the Order Book below (read-only —
 * that component is untouched). Levels are bucketed into 18px price
 * bands so tight books (BTC levels $1 apart) stay readable instead of
 * stacking 40 labels on the mid line; each band's nominal is the summed
 * USD of the levels inside it. pointer-events-none throughout, so the
 * chart crosshair / pan / zoom stay fully interactive.
 */

const BIN_PX = 18;
const WHALE_USD = 100_000;
/** Keep bands clear of the chart's right price axis. */
const AXIS_CLEARANCE = 58;

interface Band {
  key: string;
  side: "bid" | "ask";
  /** Band centre in chart pixels. */
  y: number;
  usd: number;
  levels: number;
  /** USD-weighted price of the levels in the band. */
  px: number;
}

export default function LiquidityHeatmapOverlay({
  book,
  markPx,
  priceToY,
}: {
  book: HlL2Book | null;
  markPx: number;
  /** Chart series price → pixel coordinate (null before first data). */
  priceToY: (px: number) => number | null;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const priceToYRef = useRef(priceToY);
  priceToYRef.current = priceToY;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [bands, setBands] = useState<Band[]>([]);
  const [markY, setMarkY] = useState<number | null>(null);

  /* Track the chart box so bands stay inside it at any width. */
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

  const rawLevels = useMemo(() => {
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
     price-axis drags all move the price scale, and only some of them
     fire chart events. State updates only when a band actually moves. */
  useEffect(() => {
    if (rawLevels.length === 0 || size.h === 0) {
      setBands([]);
      setMarkY(null);
      return;
    }
    let raf = 0;
    let lastSig = "";
    const project = () => {
      raf = requestAnimationFrame(project);
      const toY = priceToYRef.current;
      const buckets = new Map<string, Band & { weighted: number }>();
      for (const l of rawLevels) {
        const y = toY(l.px);
        if (y === null || y < -BIN_PX || y > size.h + BIN_PX) continue;
        const bin = Math.floor(y / BIN_PX);
        const key = `${l.side}-${bin}`;
        const existing = buckets.get(key);
        if (existing) {
          existing.usd += l.usd;
          existing.levels += 1;
          existing.weighted += l.px * l.usd;
        } else {
          buckets.set(key, {
            key,
            side: l.side,
            y: bin * BIN_PX + BIN_PX / 2,
            usd: l.usd,
            levels: 1,
            px: l.px,
            weighted: l.px * l.usd,
          });
        }
      }
      const next = [...buckets.values()]
        .map((b) => ({ ...b, px: b.usd > 0 ? b.weighted / b.usd : b.px }))
        .sort((a, b) => a.y - b.y);
      const my = markPx > 0 ? toY(markPx) : null;
      const sig =
        next.map((b) => `${b.key}:${Math.round(b.usd)}`).join("|") +
        `@${my === null ? "x" : Math.round(my)}`;
      if (sig !== lastSig) {
        lastSig = sig;
        setBands(next);
        setMarkY(my);
      }
    };
    raf = requestAnimationFrame(project);
    return () => cancelAnimationFrame(raf);
  }, [rawLevels, size.h, markPx]);

  if (bands.length === 0 || size.w === 0) {
    return <div ref={rootRef} className="pointer-events-none absolute inset-0" aria-hidden="true" />;
  }

  const maxUsd = Math.max(...bands.map((b) => b.usd));
  const maxBandW = Math.max(84, Math.min(216, size.w - AXIS_CLEARANCE - 24));
  /* Liquidity absorption: live price touching the nearest band. */
  const nearest =
    markY === null
      ? null
      : bands.reduce<Band | null>(
          (best, b) =>
            best === null || Math.abs(b.y - markY) < Math.abs(best.y - markY)
              ? b
              : best,
          null,
        );
  const absorbing =
    nearest !== null && markY !== null && Math.abs(nearest.y - markY) <= BIN_PX;

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 overflow-hidden"
      role="img"
      aria-label={`Liquidity heatmap: ${bands.filter((b) => b.side === "bid").length} bid bands, ${bands.filter((b) => b.side === "ask").length} ask bands`}
    >
      {bands.map((band) => {
        const ratio = maxUsd > 0 ? Math.sqrt(band.usd / maxUsd) : 0;
        const whale = band.usd >= WHALE_USD;
        const bid = band.side === "bid";
        const rgb = bid ? "16,185,129" : "239,68,68";
        const width = Math.round(76 + (maxBandW - 76) * ratio);
        const Icon = whale ? (bid ? Shield : Anchor) : Layers;
        const isAbsorbing = absorbing && nearest?.key === band.key;
        return (
          <div
            key={band.key}
            title={`${bid ? "Bid" : "Ask"} liquidity ${fmtUsd(band.usd)} near ${fmtPrice(band.px)}${band.levels > 1 ? ` (${band.levels} levels)` : ""}`}
            className={`absolute flex items-center gap-1 overflow-hidden rounded-sm px-1.5 font-mono text-[10px] font-bold tabular-nums ${bid ? "text-emerald-300" : "text-red-300"}`}
            style={{
              top: band.y - BIN_PX / 2 + 1,
              right: AXIS_CLEARANCE,
              width,
              height: BIN_PX - 2,
              backgroundColor: `rgba(${rgb},${(0.13 + 0.3 * ratio).toFixed(3)})`,
              border: `1px solid rgba(${rgb},${whale ? 0.85 : 0.35})`,
              boxShadow: whale ? `0 0 12px rgba(${rgb},0.35)` : undefined,
              textShadow: "0 1px 2px rgba(0,0,0,0.55)",
            }}
          >
            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{fmtUsd(band.usd)}</span>
            {band.levels > 1 && (
              <span className="whitespace-nowrap font-medium opacity-70">
                ·{band.levels}
              </span>
            )}
            {isAbsorbing && (
              <motion.span
                aria-hidden="true"
                className="ml-auto shrink-0 text-amber-300"
                animate={{ scale: [1, 1.35, 1], opacity: [1, 0.45, 1] }}
                transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
              >
                <Zap className="h-3 w-3 fill-amber-300" />
              </motion.span>
            )}
          </div>
        );
      })}
    </div>
  );
}
