"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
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
  activeSector,
  onSelectSector,
  onSelectCoin,
}: {
  rows: AssetRow[];
  activeSector: SectorKey | null;
  onSelectSector: (sector: SectorKey | null) => void;
  onSelectCoin?: (coin: string) => void;
}) {
  const [mode, setMode] = useState<"pct" | "usd">("pct");
  const [hovered, setHovered] = useState<SectorKey | null>(null);
  const [view, setView] = useState<"all" | SectorKey>("all");
  const selectView = (v: "all" | SectorKey) => {
    setView(v);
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
      .slice(0, 6);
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
            {rows.length > 0 ? fmtUsd(totalOi) : "—"}
          </span>
        </span>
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
                  {s.markets} markets
                </span>
              </span>
              <span className="mt-1.5 flex min-w-0 items-baseline gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-zinc-50">
                  {rows.length === 0
                    ? "—"
                    : mode === "pct"
                      ? `${s.sharePct.toFixed(1)}%`
                      : fmtUsd(s.oiUsd)}
                </span>
                <span className="truncate font-mono text-[11px] tabular-nums text-zinc-500">
                  {rows.length === 0
                    ? "loading"
                    : mode === "pct"
                      ? `${fmtUsd(s.oiUsd)} OI`
                      : `${s.sharePct.toFixed(1)}% share`}
                  {rows.length > 0 && ` · Vol ${fmtUsd(s.volumeUsd)}`}
                </span>
              </span>
              <span className="mt-2 flex min-w-0 items-center gap-2">
                {s.top ? (
                  <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full bg-zinc-500/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300 ring-1 ring-zinc-500/25">
                    <CoinIcon coin={s.top.coin} size={14} /> Top: {s.top.displayName} · {fmtUsd(s.top.oiUsd)}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-zinc-600">Top: —</span>
                )}
                <span className="ml-auto hidden truncate text-[10px] text-zinc-600 lg:inline">
                  {s.sub}
                </span>
              </span>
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
        <div className="relative mt-4 min-w-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-8 bottom-14"
            style={{ backgroundImage: "repeating-linear-gradient(to top, rgba(113,113,122,0.14) 0, rgba(113,113,122,0.14) 1px, transparent 1px, transparent 25%)" }}
          />
          <div className="relative grid min-w-0 items-stretch gap-2 sm:gap-4" style={{ gridTemplateColumns: `repeat(${view === "all" ? 3 : Math.max(topAssets.length, 1)}, minmax(0, 1fr))` }}>
            {(view === "all"
              ? stats.map((s) => ({ id: s.key as string, label: s.label, coin: null as string | null, oi: s.oiUsd, share: s.sharePct, color: s.color, Icon: s.Icon as typeof Bitcoin | null, sector: s.key as SectorKey | null }))
              : topAssets.map((r) => ({ id: r.coin, label: r.displayName, coin: r.coin as string | null, oi: r.oiUsd, share: totalOi > 0 ? (r.oiUsd / totalOi) * 100 : 0, color: stats.find((x) => x.key === view)!.color, Icon: null as typeof Bitcoin | null, sector: null as SectorKey | null }))
            ).map((bar, i, arr) => {
              const max = Math.max(1, ...arr.map((b) => b.oi));
              const heightPct = rows.length === 0 ? 4 : Math.max(4, (bar.oi / max) * 100);
              const active = bar.sector !== null && activeSector === bar.sector;
              return (
                <button
                  key={bar.id}
                  type="button"
                  aria-pressed={bar.sector ? active : undefined}
                  aria-label={bar.sector ? `${bar.label}: ${fmtUsd(bar.oi)}, ${bar.share.toFixed(1)}% — filter screener` : `${bar.label}: ${fmtUsd(bar.oi)}, ${bar.share.toFixed(1)}% — open asset`}
                  onClick={() => (bar.sector ? toggle(bar.sector) : bar.coin && onSelectCoin?.(bar.coin))}
                  onMouseEnter={() => bar.sector && setHovered(bar.sector)}
                  onMouseLeave={() => setHovered(null)}
                  className="group flex min-w-0 flex-col items-center rounded-lg px-0.5 pt-1 outline-none transition-colors hover:bg-zinc-500/5 focus-visible:ring-1 focus-visible:ring-emerald-400/50"
                >
                  <span className="flex h-8 min-w-0 flex-col items-center justify-end font-mono tabular-nums leading-tight">
                    <span className="max-w-full truncate text-[10px] font-bold text-zinc-100 sm:text-[11px]">
                      {rows.length === 0 ? "—" : mode === "usd" ? fmtUsd(bar.oi) : `${bar.share.toFixed(1)}%`}
                    </span>
                    <span className="max-w-full truncate text-[9px] text-zinc-500">
                      {rows.length === 0 ? "" : mode === "usd" ? `${bar.share.toFixed(1)}%` : fmtUsd(bar.oi)}
                    </span>
                  </span>
                  <span className="flex h-40 w-full items-end justify-center border-b-2 border-zinc-500/40 sm:h-48">
                    <motion.span
                      initial={false}
                      animate={{ height: `${heightPct}%` }}
                      transition={{ type: "spring", stiffness: 120, damping: 22, delay: i * 0.06 }}
                      className="block w-full max-w-16 rounded-t-md transition-[filter] group-hover:brightness-125"
                      style={{
                        background: `linear-gradient(to top, ${bar.color}55, ${bar.color})`,
                        boxShadow: `0 0 18px ${bar.color}44, inset 0 1px 0 rgba(255,255,255,0.35)`,
                        outline: active ? `1px solid ${bar.color}` : undefined,
                      }}
                    />
                  </span>
                  <span className="flex h-14 min-w-0 flex-col items-center gap-1 pt-2">
                    {bar.coin ? <CoinIcon coin={bar.coin} size={18} /> : bar.Icon ? <bar.Icon className="h-[18px] w-[18px] shrink-0" style={{ color: bar.color }} aria-hidden="true" /> : null}
                    <span className="max-w-full truncate font-mono text-[10px] font-semibold text-zinc-300 sm:text-[11px]">{bar.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {rows.length === 0 && <p className="mt-2 text-center font-mono text-[11px] text-zinc-600">Loading sector data…</p>}
        </div>
      </div>
    </section>
  );
}
