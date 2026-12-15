"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { RotateCcw } from "lucide-react";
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
}[] = [
  {
    key: "crypto",
    label: "Crypto",
    sub: "Native perp markets",
    color: "#10B981",
    ring: "ring-emerald-400/60",
  },
  {
    key: "stocks",
    label: "Stocks & Indices",
    sub: "Stocks · Indices · FX · Pre-IPO",
    color: "#3B82F6",
    ring: "ring-blue-400/60",
  },
  {
    key: "commodities",
    label: "Commodities",
    sub: "Metals · Energy",
    color: "#F59E0B",
    ring: "ring-amber-400/60",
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
    onSelectSector(activeSector === key ? null : key);

  return (
    <section
      aria-label="Open interest allocation by sector"
      className="min-w-0 border-b border-[var(--of-border)] bg-[var(--of-inset)] px-4 py-3"
    >
      {/* Header */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display text-[12px] font-bold uppercase tracking-wider text-zinc-200">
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
            onClick={() => onSelectSector(null)}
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

      {/* Segmented stacked allocation bar */}
      <div
        className="mt-3 flex h-9 w-full min-w-0 gap-1"
        role="group"
        aria-label="Sector share bar"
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
              onClick={() => toggle(s.key)}
              onMouseEnter={() => setHovered(s.key)}
              onMouseLeave={() => setHovered(null)}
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
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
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
                    Top: {s.top.displayName} · {fmtUsd(s.top.oiUsd)}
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
    </section>
  );
}
