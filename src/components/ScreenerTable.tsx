"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Star } from "lucide-react";
import { useWatchlist } from "@/hooks/useWatchlist";
import CoinIcon, { HypeMark } from "@/components/CoinIcon";
import { sectorOf, type SectorKey } from "@/components/SectorOpenInterestChart";
import {
  fmtPct,
  fmtPrice,
  fmtUsd,
  type AssetClass,
  type AssetRow,
  type Signal,
} from "@/lib/hyperliquid";

type SignalFilter = "ALL" | "IGNITION" | "CROWDED" | "CAPITULATION";
type ClassFilter = "ALL" | AssetClass;

const CLASS_FILTERS: { key: ClassFilter; label: string }[] = [
  { key: "ALL", label: "All Markets" },
  { key: "Crypto", label: "Crypto" },
  { key: "Stocks", label: "Stocks" },
  { key: "Commodity", label: "Commodities" },
  { key: "Index", label: "Indices" },
  { key: "FX", label: "FX" },
  { key: "Pre-IPO", label: "Pre-IPO" },
];

const CLASS_CHIP_STYLES: Record<Exclude<AssetClass, "Crypto">, string> = {
  Stocks: "bg-sky-400/10 text-sky-300 ring-sky-400/30",
  Commodity: "bg-amber-400/10 text-amber-300 ring-amber-400/30",
  Index: "bg-violet-400/10 text-violet-300 ring-violet-400/30",
  FX: "bg-teal-400/10 text-teal-300 ring-teal-400/30",
  "Pre-IPO": "bg-fuchsia-400/10 text-fuchsia-300 ring-fuchsia-400/30",
};

type SortKey =
  | "displayName"
  | "markPx"
  | "priceChange24h"
  | "oiUsd"
  | "oiChange15m"
  | "oiChange1h"
  | "dayVolumeUsd"
  | "oiVolRatio"
  | "fundingPct";

const FILTERS: { key: SignalFilter; label: string; dot: string }[] = [
  { key: "ALL", label: "All Liquid", dot: "bg-zinc-300" },
  { key: "IGNITION", label: "Ignition", dot: "bg-emerald-400" },
  { key: "CROWDED", label: "Crowded", dot: "bg-orange-400" },
  { key: "CAPITULATION", label: "Capitulation", dot: "bg-sky-400" },
];

const SIGNAL_STYLES: Record<Exclude<Signal, null>, string> = {
  IGNITION: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30",
  CROWDED: "bg-orange-400/10 text-orange-300 ring-orange-400/30",
  CAPITULATION: "bg-sky-400/10 text-sky-300 ring-sky-400/30",
  ILLIQUID: "bg-zinc-400/10 text-zinc-400 ring-zinc-400/20",
};

const SIGNAL_LABELS: Record<Exclude<Signal, null>, string> = {
  IGNITION: "IGNITION",
  CROWDED: "CROWDED",
  CAPITULATION: "CAPITULATION",
  ILLIQUID: "ILLIQUID",
};

function DeltaCell({ value }: { value: number | null }) {
  if (value === null) return <span className="text-zinc-600">—</span>;
  return (
    <span className={value >= 0 ? "text-emerald-400" : "text-red-400"}>
      {fmtPct(value)}
    </span>
  );
}

interface ScreenerTableProps {
  rows: AssetRow[];
  query: string;
  selected: string;
  onSelect: (coin: string) => void;
  /** Sector locked from the OI allocation chart; null = all sectors. */
  sector?: SectorKey | null;
  watchlistOnly?: boolean;
}

export default function ScreenerTable({
  rows,
  query,
  selected,
  onSelect,
  sector = null,
  watchlistOnly = false,
}: ScreenerTableProps) {
  const watchlist = useWatchlist();
  const [filter, setFilter] = useState<SignalFilter>("ALL");
  const [classFilter, setClassFilter] = useState<ClassFilter>("ALL");
  const [hideIlliquid, setHideIlliquid] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>("oiUsd");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);

  const visible = useMemo(() => {
    const q = query.trim().toUpperCase();
    const filtered = rows.filter((r) => {
      if (hideIlliquid && r.signal === "ILLIQUID") return false;
      if (filter !== "ALL" && r.signal !== filter) return false;
      if (classFilter !== "ALL" && r.assetClass !== classFilter) return false;
      if (sector !== null && sectorOf(r) !== sector) return false;
      if (watchlistOnly && !watchlist.coins.includes(r.coin)) return false;
      if (q && !r.displayName.includes(q) && !r.coin.includes(q)) return false;
      return true;
    });
    const sorted = [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" && typeof bv === "string") {
        return av.localeCompare(bv) * sortDir;
      }
      const an = (av as number | null) ?? Number.NEGATIVE_INFINITY;
      const bn = (bv as number | null) ?? Number.NEGATIVE_INFINITY;
      return (an - bn) * sortDir;
    });
    return sorted;
  }, [rows, query, filter, classFilter, sector, hideIlliquid, sortKey, sortDir, watchlistOnly, watchlist.coins]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(key === "displayName" ? 1 : -1);
    }
  };

  const counts = useMemo(() => {
    const map = new Map<SignalFilter, number>([
      ["ALL", 0],
      ["IGNITION", 0],
      ["CROWDED", 0],
      ["CAPITULATION", 0],
    ]);
    for (const r of rows) {
      if (r.signal !== "ILLIQUID") map.set("ALL", (map.get("ALL") ?? 0) + 1);
      if (r.signal === "IGNITION") map.set("IGNITION", (map.get("IGNITION") ?? 0) + 1);
      if (r.signal === "CROWDED") map.set("CROWDED", (map.get("CROWDED") ?? 0) + 1);
      if (r.signal === "CAPITULATION")
        map.set("CAPITULATION", (map.get("CAPITULATION") ?? 0) + 1);
    }
    return map;
  }, [rows]);

  const th = (
    label: string,
    key: SortKey,
    align: "left" | "right" = "right",
  ) => (
    <th
      key={key}
      className={`px-3 py-2.5 font-semibold ${align === "left" ? "text-left" : "text-right"}`}
    >
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-zinc-100 ${
          sortKey === key ? "text-zinc-100" : "text-zinc-500"
        }`}
      >
        {label}
        {sortKey === key ? (
          sortDir === -1 ? (
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ArrowUp className="h-3 w-3" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />
        )}
      </button>
    </th>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-4">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors ${
                active
                  ? "bg-zinc-100 text-zinc-900 ring-zinc-100"
                  : "bg-zinc-500/10 text-zinc-400 ring-zinc-500/25 hover:text-zinc-100"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${f.dot}`} aria-hidden="true" />
              {f.label}
              <span className="font-mono text-[10px] tabular-nums opacity-60">
                {counts.get(f.key) ?? 0}
              </span>
            </button>
          );
        })}
        <label className="relative ml-auto shrink-0">
          <span className="sr-only">Asset class</span>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as ClassFilter)}
            className="appearance-none rounded-full border border-zinc-500/25 bg-zinc-500/10 py-1.5 pl-3 pr-8 text-xs font-semibold text-zinc-300 outline-none transition-colors focus:border-emerald-400/50"
          >
            {CLASS_FILTERS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-400">
          Hide Illiquid (&lt;$10M OI)
          <button
            type="button"
            role="switch"
            aria-checked={hideIlliquid}
            onClick={() => setHideIlliquid((v) => !v)}
            className={`relative h-5 w-9 rounded-full transition-colors ${
              hideIlliquid ? "bg-emerald-500/80" : "bg-zinc-700"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                hideIlliquid ? "left-[18px]" : "left-0.5"
              }`}
            />
          </button>
        </label>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead className="sticky top-0 z-10 bg-[var(--of-surface)]">
            <tr className="border-y border-[var(--of-border)] text-[11px]">
              {th("Asset", "displayName", "left")}
              {th("Price", "markPx")}
              {th("24h %", "priceChange24h")}
              {th("Open Interest", "oiUsd")}
              {th("Δ OI 15m", "oiChange15m")}
              {th("Δ OI 1h", "oiChange1h")}
              {th("24h Volume", "dayVolumeUsd")}
              {th("OI/Vol %", "oiVolRatio")}
              {th("Funding %", "fundingPct")}
              <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-zinc-500">
                Signal
              </th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {visible.map((r) => {
              const isActive = r.coin === selected;
              return (
                <tr
                  key={r.coin}
                  onClick={() => onSelect(r.coin)}
                  className={`cursor-pointer border-b border-zinc-500/15 transition-colors ${
                    isActive ? "bg-emerald-400/[0.07]" : "hover:bg-zinc-500/10"
                  }`}
                >
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={watchlist.has(r.coin) ? `Remove ${r.displayName} from watchlist` : `Add ${r.displayName} to watchlist`}
                        aria-pressed={watchlist.has(r.coin)}
                        onClick={(e) => { e.stopPropagation(); watchlist.toggle(r.coin); }}
                        className="shrink-0 rounded p-0.5 text-zinc-600 transition-colors hover:text-amber-400"
                      >
                        <Star className={`h-4 w-4 ${watchlist.has(r.coin) ? "fill-amber-400 text-amber-400" : ""}`} aria-hidden="true" />
                      </button>
                      <span className="relative shrink-0">
                        <CoinIcon coin={r.coin} size={22} />
                        <span className="absolute -bottom-1 -right-1">
                          <HypeMark size={12} />
                        </span>
                      </span>
                      <span className="inline-flex items-baseline gap-1.5">
                        <span className="font-sans text-[13px] font-bold tracking-tight text-zinc-50">
                          {r.displayName}
                        </span>
                        <span className="text-[10px] font-medium text-zinc-500">
                          {r.maxLeverage}x
                        </span>
                        {r.assetClass !== "Crypto" && (
                          <span
                            className={`translate-y-[-1px] rounded-full px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-wider ring-1 ${CLASS_CHIP_STYLES[r.assetClass as Exclude<AssetClass, "Crypto">]}`}
                          >
                            {r.assetClass}
                            {r.dex ? ` · ${r.dex}` : ""}
                          </span>
                        )}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right text-zinc-200">
                    {fmtPrice(r.markPx)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right ${
                      r.priceChange24h >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {fmtPct(r.priceChange24h)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-zinc-100">
                    {fmtUsd(r.oiUsd)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <DeltaCell value={r.oiChange15m} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <DeltaCell value={r.oiChange1h} />
                  </td>
                  <td className="px-3 py-2 text-right text-zinc-300">
                    {fmtUsd(r.dayVolumeUsd)}
                  </td>
                  <td className="px-3 py-2 text-right text-zinc-300">
                    {r.oiVolRatio.toFixed(1)}%
                  </td>
                  <td
                    className={`px-3 py-2 text-right ${
                      Math.abs(r.fundingPct) >= 0.05
                        ? "font-semibold text-orange-300"
                        : "text-zinc-300"
                    }`}
                  >
                    {fmtPct(r.fundingPct, 4)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {r.signal ? (
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 font-sans text-[10px] font-bold tracking-wider ring-1 ${SIGNAL_STYLES[r.signal]}`}
                      >
                        {SIGNAL_LABELS[r.signal]}
                      </span>
                    ) : (
                      <span className="text-zinc-700">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-14 text-center font-sans text-sm text-zinc-500">
                  {watchlistOnly
                    ? "Watchlist is empty — tap the star on any asset to save it here (local to this browser)."
                    : "No assets match the current filters."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
