"use client";
import BrandLoader, { MatrixLoader, SyncIndicator } from "./BrandLoader";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bitcoin, Gem, LayoutGrid, TrendingUp } from "lucide-react";
import CoinIcon from "@/components/CoinIcon";
import { fmtUsd, type AssetRow } from "@/lib/hyperliquid";

/**
 * Open Interest allocation by sector, aggregated live from the loaded
 * screener rows. Three buckets: Crypto (main dex), Stocks & Indices
 * (HIP-3 TradFi: stocks, indices, pre-IPO and FX), Commodities.
 * Clicking a sector locks it and filters the screener table below.
 */

export type SectorKey = "crypto" | "stocks" | "commodities";

export function sectorOf(row: AssetRow): SectorKey {
  if (row.assetClass === "Crypto") return "crypto";
  if (row.assetClass === "Commodity") return "commodities";
  return "stocks";
}

const SECTORS: {
  key: SectorKey;
  label: string;
  sub: string;
  color: string;
  ring: string;
  Icon: typeof Bitcoin;
}[] = [
  {
    key: "crypto",
    label: "Crypto",
    sub: "Native perp markets",
    color: "#10B981",
    ring: "ring-emerald-400/60",
    Icon: Bitcoin,
  },
  {
    key: "stocks",
    label: "Stocks & Indices",
    sub: "Stocks · Indices · FX · Pre-IPO",
    color: "#3B82F6",
    ring: "ring-blue-400/60",
    Icon: TrendingUp,
  },
  {
    key: "commodities",
    label: "Commodities",
    sub: "Metals · Energy",
    color: "#F59E0B",
    ring: "ring-amber-400/60",
    Icon: Gem,
  },
];

interface SectorStat {
  key: SectorKey;
  oiUsd: number;
  sharePct: number;
  volumeUsd: number;
  markets: number;
  top: AssetRow | null;
}

export default function SectorOpenInterestChart({
  rows,
  isLoading = false,
  activeSector,
  onSelectSector,
  onSelectCoin,
}: {
  rows: AssetRow[];
  isLoading?: boolean;
  activeSector: SectorKey | null;
  onSelectSector: (sector: SectorKey | null) => void;
  onSelectCoin?: (coin: string) => void;
}) {
  const [mode, setMode] = useState<"pct" | "usd">("pct");
  const [hovered, setHovered] = useState<SectorKey | null>(null);
  const [view, setView] = useState<"all" | SectorKey>("all");
  /* Column tapped once = highlighted + detail popover; tapped again = act
     (filter sector / open asset). Cards and tabs stay one-click. */
  const [selectedBar, setSelectedBar] = useState<string | null>(null);
  const selectView = (v: "all" | SectorKey) => {
    setView(v);
    setSelectedBar(null);
    onSelectSector(v === "all" ? null : v);
  };

  const { stats, totalOi } = useMemo(() => {
    const byKey = new Map<SectorKey, SectorStat>(
      SECTORS.map((s) => [
        s.key,
        { key: s.key, oiUsd: 0, sharePct: 0, volumeUsd: 0, markets: 0, top: null },
      ]),
    );
    let total = 0;
    for (const row of rows) {
      const stat = byKey.get(sectorOf(row));
      if (!stat) continue;
      stat.oiUsd += row.oiUsd;
      stat.volumeUsd += row.dayVolumeUsd;
      stat.markets += 1;
      if (!stat.top || row.oiUsd > stat.top.oiUsd) stat.top = row;
      total += row.oiUsd;
    }
    for (const stat of byKey.values()) {
      stat.sharePct = total > 0 ? (stat.oiUsd / total) * 100 : 0;
    }
    return { stats: SECTORS.map((s) => ({ ...s, ...byKey.get(s.key)! })), totalOi: total };
  }, [rows]);

  const toggle = (key: SectorKey) =>
    selectView(activeSector === key ? "all" : key);
  useEffect(() => {
    setView(activeSector ?? "all");
  }, [activeSector]);
  const topAssets = useMemo(() => {
    if (view === "all") return [];
    return rows
      .filter((r) => sectorOf(r) === view)
      .sort((a, b) => b.oiUsd - a.oiUsd)
      .slice(0, 12);
  }, [rows, view]);

  return (
    <section
      aria-label="Open interest allocation by sector"
      className="min-w-0 border-b border-[var(--of-border)] bg-[var(--of-inset)] px-4 py-3"
    >
      {/* Header */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="w-full font-display text-[12px] font-bold uppercase tracking-wider text-zinc-200 sm:w-auto">
          Open Interest Allocation by Sector
        </h2>
        <span className="font-mono text-[12px] tabular-nums text-zinc-500">
          Total OI{" "}
          <span className="font-semibold text-zinc-100">
            {isLoading ? <MatrixLoader className="!h-3.5 !w-3.5 align-[-2px]" /> : fmtUsd(totalOi)}
          </span>
        </span>
        {rows.length > 0 && <SyncIndicator label="live sync" />}
        <div
          className="ml-auto flex shrink-0 rounded-full border border-zinc-500/25 bg-zinc-500/10 p-0.5"
          role="group"
          aria-label="Value mode"
        >
          {(
            [
              ["pct", "% Share"],
              ["usd", "$ Value"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                mode === key
                  ? "bg-zinc-100 text-zinc-900"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Sector cards */}
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
        {stats.map((s) => {
          const active = activeSector === s.key;
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(s.key)}
              onMouseEnter={() => setHovered(s.key)}
              onMouseLeave={() => setHovered(null)}
              className={`min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-3 text-left transition-colors hover:border-zinc-600 ${
                active ? `ring-1 ${s.ring}` : ""
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `${s.color}26`, color: s.color, boxShadow: `inset 0 0 0 1px ${s.color}55, 0 0 12px ${s.color}33` }}
                  aria-hidden="true"
                >
                  <s.Icon className="h-4 w-4" />
                </span>
                <span className="truncate font-display text-[13px] font-bold tracking-tight text-zinc-100">
                  {s.label}
                </span>
                <span className="ml-auto shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                  {isLoading ? "" : `${s.markets} markets`}
                </span>
              </span>
              <AnimatePresence mode="wait" initial={false}>
              {isLoading ? (
                <motion.span key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
                  className="mt-1.5 flex min-h-[62px] items-center justify-center gap-3" role="status" aria-label={`Loading ${s.label}`}>
                  <MatrixLoader />
                  <span className="flex flex-col gap-1.5" aria-hidden="true">
                    <span className="h-4 w-20 animate-pulse rounded bg-zinc-500/20" />
                    <span className="h-3 w-28 animate-pulse rounded bg-zinc-500/15" />
                  </span>
                </motion.span>
              ) : (
                <motion.span key="loaded" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} className="block min-h-[62px]">
                  <span className="mt-1.5 flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-xl font-bold tabular-nums text-zinc-50">
                      {mode === "pct" ? `${s.sharePct.toFixed(1)}%` : fmtUsd(s.oiUsd)}
                    </span>
                    <span className="truncate font-mono text-[11px] tabular-nums text-zinc-500">
                      {mode === "pct" ? `${fmtUsd(s.oiUsd)} OI` : `${s.sharePct.toFixed(1)}% share`}
                      {` · Vol ${fmtUsd(s.volumeUsd)}`}
                    </span>
                  </span>
                  <span className="mt-2 flex min-w-0 items-center gap-2">
                    {s.top && (
                      <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full bg-zinc-500/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300 ring-1 ring-zinc-500/25">
                        <CoinIcon coin={s.top.coin} size={14} /> Top: {s.top.displayName} · {fmtUsd(s.top.oiUsd)}
                      </span>
                    )}
                    <span className="ml-auto hidden truncate text-[10px] text-zinc-600 lg:inline">{s.sub}</span>
                  </span>
                </motion.span>
              )}
              </AnimatePresence>
            </button>
          );
        })}
      </div>

      {/* All Sectors / per-sector OI views */}
      <div className="mt-3 min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="tablist" aria-label="Sector OI view">
          <button type="button" role="tab" aria-selected={view === "all"} onClick={() => selectView("all")}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ring-1 transition-colors ${view === "all" ? "bg-zinc-100 text-zinc-900 ring-zinc-100" : "bg-zinc-500/10 text-zinc-400 ring-zinc-500/25 hover:text-zinc-100"}`}>
            <LayoutGrid className="h-3 w-3" aria-hidden="true" /> All Sectors
          </button>
          {stats.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={view === s.key} onClick={() => selectView(s.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ring-1 transition-colors ${view === s.key ? "text-white" : "bg-zinc-500/10 text-zinc-400 ring-zinc-500/25 hover:text-zinc-100"}`}
              style={view === s.key ? { backgroundColor: s.color, boxShadow: `0 0 14px ${s.color}66` } : undefined}>
              <s.Icon className="h-3 w-3" aria-hidden="true" /> {s.label}
            </button>
          ))}
          <span className="ml-auto hidden font-mono text-[10px] uppercase tracking-wider text-zinc-600 sm:inline">
            {view === "all" ? "OI by sector" : "Top assets by OI"}
          </span>
        </div>
        {/* Vertical column chart — tall columns on a baseline, click to filter/open */}
        {isLoading ? (
          <div className="mt-4 flex min-h-[220px] items-center justify-center" role="status" aria-label="Loading sector chart">
            <BrandLoader compact />
          </div>
        ) : (
        <div className={`relative min-w-0 ${view !== "all" && topAssets.length > 6 ? "mt-6" : "mt-4"}`}>
          {view !== "all" && topAssets.length > 6 && (
            <span className="pointer-events-none absolute -top-4 right-0 z-10 font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-500">
              Top {topAssets.length} · swipe →
            </span>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-8 bottom-14"
            style={{ backgroundImage: "repeating-linear-gradient(to top, rgba(113,113,122,0.14) 0, rgba(113,113,122,0.14) 1px, transparent 1px, transparent 25%)" }}
          />
          <div
            className={`relative grid min-w-0 items-stretch gap-2 sm:gap-4 ${view !== "all" && topAssets.length > 6 ? "snap-x snap-mandatory overflow-x-auto pb-1 [scrollbar-width:thin]" : ""}`}
            style={{
              gridTemplateColumns:
                view === "all"
                  ? "repeat(3, minmax(0, 1fr))"
                  : `repeat(${Math.max(topAssets.length, 1)}, minmax(${topAssets.length > 6 ? "76px" : "0"}, 1fr))`,
              ...(view !== "all" && topAssets.length > 6
                ? {
                    maskImage:
                      "linear-gradient(to right, #000 0, #000 calc(100% - 28px), transparent 100%)",
                    WebkitMaskImage:
                      "linear-gradient(to right, #000 0, #000 calc(100% - 28px), transparent 100%)",
                  }
                : {}),
            }}
          >
            {(view === "all"
              ? stats.map((s) => ({ id: s.key as string, label: s.label, coin: null as string | null, oi: s.oiUsd, share: s.sharePct, volume: s.volumeUsd, markets: s.markets as number | null, topLabel: s.top ? `${s.top.displayName} · ${fmtUsd(s.top.oiUsd)}` : null, price: null as number | null, change24h: null as number | null, color: s.color, Icon: s.Icon as typeof Bitcoin | null, sector: s.key as SectorKey | null }))
              : topAssets.map((r) => ({ id: r.coin, label: r.displayName, coin: r.coin as string | null, oi: r.oiUsd, share: totalOi > 0 ? (r.oiUsd / totalOi) * 100 : 0, volume: r.dayVolumeUsd, markets: null as number | null, topLabel: null as string | null, price: r.markPx as number | null, change24h: r.priceChange24h as number | null, color: stats.find((x) => x.key === view)!.color, Icon: null as typeof Bitcoin | null, sector: null as SectorKey | null }))
            ).map((bar, i, arr) => {
              const max = Math.max(1, ...arr.map((b) => b.oi));
              const heightPct = rows.length === 0 ? 4 : Math.max(4, (bar.oi / max) * 100);
              const active = bar.sector !== null && activeSector === bar.sector;
              const selected = selectedBar === bar.id;
              const act = () =>
                bar.sector ? toggle(bar.sector) : bar.coin && onSelectCoin?.(bar.coin);
              return (
                <button
                  key={bar.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${bar.label}: ${fmtUsd(bar.oi)}, ${bar.share.toFixed(1)}% of total OI. ${selected ? (bar.sector ? "Tap again to filter screener" : "Tap again to open asset") : "Tap for details"}`}
                  onClick={() => (selected ? act() : setSelectedBar(bar.id))}
                  onMouseEnter={() => { if (bar.sector) setHovered(bar.sector); }}
                  onMouseLeave={() => setHovered(null)}
                  onKeyDown={(e) => { if (e.key === "Escape") setSelectedBar(null); }}
                  className={`group relative flex min-w-0 snap-center flex-col items-center rounded-lg px-0.5 pt-1 outline-none transition-colors hover:bg-zinc-500/5 focus-visible:ring-1 focus-visible:ring-emerald-400/50 ${selected ? "bg-zinc-500/10 ring-1" : ""}`}
                  style={selected ? ({ "--tw-ring-color": `${bar.color}99` } as React.CSSProperties) : undefined}
                >
                  <span className="flex h-9 min-w-0 -translate-y-1 flex-col items-center justify-end pb-1 font-mono tabular-nums leading-tight">
                    <span className="max-w-full truncate text-[11px] font-extrabold tracking-tight text-zinc-50 sm:text-xs">
                      {mode === "usd" ? fmtUsd(bar.oi) : `${bar.share.toFixed(1)}%`}
                    </span>
                    <span className="max-w-full truncate text-[9px] font-bold text-zinc-400 sm:text-[10px]">
                      {mode === "usd" ? `${bar.share.toFixed(1)}%` : fmtUsd(bar.oi)}
                    </span>
                  </span>
                  <span className="flex h-40 w-full items-end justify-center border-b-2 border-zinc-500/40 sm:h-48">
                    <motion.span
                      key={`${view}-${bar.id}`}
                      initial={{ scaleY: 0.15, opacity: 0 }}
                      animate={{ scaleY: 1, opacity: 1 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1], delay: i * 0.03 }}
                      className={`block w-full max-w-16 rounded-t-md transition-[filter,opacity] group-hover:brightness-125 ${selected ? "brightness-125" : selectedBar ? "opacity-45" : ""}`}
                      style={{
                        height: `${heightPct}%`,
                        transformOrigin: "bottom",
                        background: `linear-gradient(to top, ${bar.color}55, ${bar.color})`,
                        boxShadow: selected
                          ? `0 0 26px ${bar.color}88, inset 0 1px 0 rgba(255,255,255,0.5)`
                          : `0 0 18px ${bar.color}44, inset 0 1px 0 rgba(255,255,255,0.35)`,
                        outline: selected || active ? `2px solid ${bar.color}` : undefined,
                        outlineOffset: selected ? "2px" : undefined,
                      }}
                    />
                  </span>
                  <span className="flex h-14 min-w-0 flex-col items-center gap-1 pt-2">
                    {bar.coin ? <CoinIcon coin={bar.coin} size={18} /> : bar.Icon ? <bar.Icon className="h-[18px] w-[18px] shrink-0" style={{ color: bar.color }} aria-hidden="true" /> : null}
                    <span className={`max-w-full truncate font-mono text-[10px] font-extrabold sm:text-[11px] ${selected ? "text-zinc-50" : "text-zinc-200"}`}>{bar.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {(() => {
            const bars = view === "all"
              ? stats.map((x) => ({ id: x.key as string, label: x.label, coin: null as string | null, oi: x.oiUsd, share: x.sharePct, volume: x.volumeUsd, markets: x.markets as number | null, topLabel: x.top ? `${x.top.displayName} · ${fmtUsd(x.top.oiUsd)}` : null, price: null as number | null, change24h: null as number | null, color: x.color, sector: x.key as SectorKey | null }))
              : topAssets.map((r) => ({ id: r.coin, label: r.displayName, coin: r.coin as string | null, oi: r.oiUsd, share: totalOi > 0 ? (r.oiUsd / totalOi) * 100 : 0, volume: r.dayVolumeUsd, markets: null as number | null, topLabel: null as string | null, price: r.markPx as number | null, change24h: r.priceChange24h as number | null, color: stats.find((x) => x.key === view)!.color, sector: null as SectorKey | null }));
            const sel = bars.find((x) => x.id === selectedBar);
            if (!sel) return null;
            return (
              <motion.div
                key={sel.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 28 }}
                role="status"
                className="mt-2 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border bg-[var(--of-inset)] px-3 py-2"
                style={{ borderColor: `${sel.color}66` }}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 font-display text-[13px] font-extrabold text-zinc-50">
                  {sel.coin && <CoinIcon coin={sel.coin} size={16} />}
                  <span className="truncate">{sel.label}</span>
                </span>
                <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-200">
                  OI {fmtUsd(sel.oi)} <span className="text-zinc-500">│</span> {sel.share.toFixed(1)}%
                </span>
                <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-400">Vol {fmtUsd(sel.volume)}</span>
                {sel.markets !== null && (
                  <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-400">{sel.markets} markets</span>
                )}
                {sel.topLabel && (
                  <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-400">Top {sel.topLabel}</span>
                )}
                {sel.price !== null && (
                  <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-400">
                    ${sel.price.toLocaleString("en-US", { maximumFractionDigits: sel.price >= 100 ? 2 : 4 })}
                    {sel.change24h !== null && (
                      <span className={sel.change24h >= 0 ? "text-emerald-400" : "text-red-400"}>
                        {" "}{sel.change24h >= 0 ? "+" : ""}{sel.change24h.toFixed(2)}%
                      </span>
                    )}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => (sel.sector ? toggle(sel.sector) : sel.coin && onSelectCoin?.(sel.coin))}
                  className="ml-auto shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase tracking-wider text-white transition-[filter] hover:brightness-110"
                  style={{ backgroundColor: sel.color }}
                >
                  {sel.sector ? (activeSector === sel.sector ? "Show all" : "Filter") : "Open asset"}
                </button>
                <button
                  type="button"
                  aria-label="Close details"
                  onClick={() => setSelectedBar(null)}
                  className="shrink-0 rounded-full px-1.5 py-1 font-mono text-[11px] font-bold text-zinc-500 hover:text-zinc-100"
                >
                  ✕
                </button>
              </motion.div>
            );
          })()}
        </div>
        )}
      </div>
    </section>
  );
}
