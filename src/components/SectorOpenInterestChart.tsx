"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Bitcoin, Gem, LayoutGrid, RotateCcw, TrendingUp } from "lucide-react";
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
}: {
  rows: AssetRow[];
  activeSector: SectorKey | null;
  onSelectSector: (sector: SectorKey | null) => void;
}) {
  const [mode, setMode] = useState<"pct" | "usd">("pct");
  const [hovered, setHovered] = useState<SectorKey | null>(null);
  /* Drag/scrub across the stacked bar: pointer position picks the sector,
     tooltip follows, release locks the filter. */
  const barRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const suppressClickRef = useRef(0);
  const [scrub, setScrub] = useState<{ key: SectorKey; xPct: number } | null>(null);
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

  const sectorAt = (clientX: number): { key: SectorKey; xPct: number } | null => {
    const el = barRef.current;
    if (!el || rows.length === 0) return null;
    const rect = el.getBoundingClientRect();
    const xPct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    let acc = 0;
    for (const st of stats) {
      acc += st.sharePct;
      if (xPct <= acc) return { key: st.key, xPct };
    }
    return { key: stats[stats.length - 1].key, xPct };
  };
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
        {activeSector && (
          <button
            type="button"
            onClick={() => selectView("all")}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-500/30 bg-zinc-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300 transition-colors hover:text-zinc-50"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset / All Sectors
          </button>
        )}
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

      {/* Segmented stacked allocation bar — drag/scrub to inspect, release to lock */}
      <div className="relative mt-3 min-w-0">
        {scrub && (() => {
          const st = stats.find((x) => x.key === scrub.key)!;
          return (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-9 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-zinc-500/30 bg-zinc-900 px-2 py-1 font-mono text-[10px] font-bold tabular-nums text-zinc-100 shadow-lg"
              style={{ left: `${Math.min(88, Math.max(12, scrub.xPct))}%` }}
            >
              <span style={{ color: st.color }}>{st.label}</span>
              {" · "}
              {mode === "pct" ? `${st.sharePct.toFixed(1)}% · ${fmtUsd(st.oiUsd)}` : `${fmtUsd(st.oiUsd)} · ${st.sharePct.toFixed(1)}%`}
            </div>
          );
        })()}
      <div
        ref={barRef}
        className="flex h-9 w-full min-w-0 cursor-ew-resize touch-pan-y select-none gap-1"
        role="group"
        aria-label="Sector share bar — drag to inspect a sector, release to filter"
        onPointerDown={(e) => {
          const hit = sectorAt(e.clientX);
          if (!hit) return;
          draggingRef.current = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          setScrub(hit);
          setHovered(hit.key);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const hit = sectorAt(e.clientX);
          if (hit) { setScrub(hit); setHovered(hit.key); }
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          const hit = sectorAt(e.clientX);
          setScrub(null);
          if (hit) {
            suppressClickRef.current = Date.now();
            selectView(hit.key);
          }
        }}
        onPointerCancel={() => { draggingRef.current = false; setScrub(null); }}
      >
        {stats.map((s) => {
          const highlighted = hovered === s.key || activeSector === s.key;
          const dimmed =
            (hovered !== null && hovered !== s.key) ||
            (activeSector !== null && activeSector !== s.key);
          return (
            <motion.button
              key={s.key}
              type="button"
              aria-pressed={activeSector === s.key}
              aria-label={`${s.label}: ${s.sharePct.toFixed(1)}% of open interest, ${fmtUsd(s.oiUsd)}`}
              onClick={() => {
                if (Date.now() - suppressClickRef.current < 350) return;
                toggle(s.key);
              }}
              onMouseEnter={() => setHovered(s.key)}
              onMouseLeave={() => { if (!draggingRef.current) setHovered(null); }}
              onFocus={() => setHovered(s.key)}
              onBlur={() => setHovered(null)}
              initial={false}
              animate={{
                width: `${Math.max(s.sharePct, rows.length > 0 ? 1.5 : 33.33)}%`,
                opacity: dimmed ? 0.35 : 1,
              }}
              transition={{ type: "spring", stiffness: 160, damping: 26 }}
              className={`flex min-w-0 items-center justify-center overflow-hidden rounded-md font-mono text-[11px] font-bold tabular-nums text-white ${
                highlighted ? "ring-1 ring-white/70" : ""
              }`}
              style={{
                backgroundColor: `${s.color}${highlighted ? "" : "B3"}`,
                boxShadow: highlighted ? `0 0 18px ${s.color}66` : undefined,
              }}
            >
              {s.sharePct >= 9 && (
                <span className="whitespace-nowrap px-1">
                  {mode === "pct"
                    ? `${s.sharePct.toFixed(1)}%`
                    : fmtUsd(s.oiUsd)}
                </span>
              )}
            </motion.button>
          );
        })}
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
        <div className="mt-3 flex min-w-0 flex-col gap-2">
          {(view === "all"
            ? stats.map((s) => ({ id: s.key, label: s.label, coin: null as string | null, oi: s.oiUsd, share: s.sharePct, color: s.color, Icon: s.Icon as typeof Bitcoin | null }))
            : topAssets.map((r) => ({ id: r.coin, label: r.displayName, coin: r.coin as string | null, oi: r.oiUsd, share: totalOi > 0 ? (r.oiUsd / totalOi) * 100 : 0, color: stats.find((x) => x.key === view)!.color, Icon: null as typeof Bitcoin | null }))
          ).map((bar, i, arr) => {
            const max = Math.max(1, ...arr.map((b) => b.oi));
            return (
              <div key={bar.id} className="flex min-w-0 items-center gap-2">
                <span className="flex w-20 shrink-0 items-center gap-1.5 truncate font-mono text-[11px] font-semibold text-zinc-300 sm:w-32">
                  {bar.coin ? <CoinIcon coin={bar.coin} size={16} /> : bar.Icon ? <bar.Icon className="h-4 w-4 shrink-0" style={{ color: bar.color }} aria-hidden="true" /> : null}
                  <span className="truncate">{bar.label}</span>
                </span>
                <div className="h-5 min-w-0 flex-1 overflow-hidden rounded bg-zinc-500/10">
                  <motion.div initial={false} animate={{ width: `${Math.max(2, (bar.oi / max) * 100)}%` }}
                    transition={{ type: "spring", stiffness: 150, damping: 24, delay: i * 0.04 }}
                    className="h-full rounded" style={{ background: `linear-gradient(90deg, ${bar.color}99, ${bar.color})`, boxShadow: `0 0 12px ${bar.color}55` }} />
                </div>
                <span className="flex w-32 shrink-0 items-center justify-end gap-1.5 font-mono text-[11px] tabular-nums sm:w-40 sm:gap-2">
                  <span className="font-semibold text-zinc-400">
                    {rows.length === 0 ? "—" : fmtUsd(bar.oi)}
                  </span>
                  <span className="h-3.5 w-px shrink-0 bg-zinc-500/40" aria-hidden="true" />
                  <span className="w-12 text-right font-bold text-zinc-100">
                    {rows.length === 0 ? "—" : `${bar.share.toFixed(1)}%`}
                  </span>
                </span>
              </div>
            );
          })}
          {rows.length === 0 && <p className="font-mono text-[11px] text-zinc-600">Loading sector data…</p>}
        </div>
      </div>
    </section>
  );
}
