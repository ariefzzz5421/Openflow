"use client";

import { useMemo } from "react";
import {
  fmtPct,
  fmtPrice,
  type AssetClass,
  type AssetRow,
} from "@/lib/hyperliquid";
import CoinIcon from "@/components/CoinIcon";

/**
 * Sector price tape: the top 3 markets per asset class, ranked by open
 * interest (the size measure for perp markets), scrolling in a loop
 * above the integrations strip. Tapping an item opens that market.
 */

const SECTORS: { cls: AssetClass; label: string; chip: string }[] = [
  { cls: "Crypto", label: "Crypto", chip: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30" },
  { cls: "Stocks", label: "Stocks", chip: "bg-sky-400/10 text-sky-300 ring-sky-400/30" },
  { cls: "Commodity", label: "Commodities", chip: "bg-amber-400/10 text-amber-300 ring-amber-400/30" },
  { cls: "Index", label: "Indices", chip: "bg-violet-400/10 text-violet-300 ring-violet-400/30" },
  { cls: "FX", label: "FX", chip: "bg-teal-400/10 text-teal-300 ring-teal-400/30" },
  { cls: "Pre-IPO", label: "Pre-IPO", chip: "bg-fuchsia-400/10 text-fuchsia-300 ring-fuchsia-400/30" },
];

const TOP_N = 3;

export default function SectorTape({
  rows,
  onSelectCoin,
}: {
  rows: AssetRow[];
  onSelectCoin: (coin: string) => void;
}) {
  const items = useMemo(() => {
    const out: { row: AssetRow; label: string; chip: string }[] = [];
    for (const s of SECTORS) {
      const top = rows
        .filter((r) => r.assetClass === s.cls)
        .sort((a, b) => b.oiUsd - a.oiUsd)
        .slice(0, TOP_N);
      for (const row of top) out.push({ row, label: s.label, chip: s.chip });
    }
    return out;
  }, [rows]);

  if (items.length === 0) return null;

  const tapeItems = (copy: number) => (
    <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
      {items.map(({ row, label, chip }) => (
        <button
          key={`${copy}-${row.coin}`}
          type="button"
          tabIndex={copy === 1 ? -1 : 0}
          onClick={() => onSelectCoin(row.coin)}
          className="flex shrink-0 items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-zinc-500/10"
        >
          <span
            className={`rounded-full px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-wider ring-1 ${chip}`}
          >
            {label}
          </span>
          <CoinIcon coin={row.coin} size={16} />
          <span className="font-sans text-[12px] font-bold tracking-tight text-zinc-100">
            {row.displayName}
          </span>
          <span className="font-mono text-[12px] tabular-nums text-zinc-300">
            {fmtPrice(row.markPx)}
          </span>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              row.priceChange24h >= 0 ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {fmtPct(row.priceChange24h)}
          </span>
        </button>
      ))}
    </div>
  );

  return (
    <div
      aria-label="Top markets by sector"
      className="tape-mask overflow-hidden border-b border-[var(--of-border)] bg-[var(--of-header)]"
    >
      <div className="tape-track flex w-max">
        {tapeItems(0)}
        {tapeItems(1)}
      </div>
    </div>
  );
}
