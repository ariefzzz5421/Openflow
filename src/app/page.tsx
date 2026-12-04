"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useHyperliquidScreener } from "@/hooks/useHyperliquidScreener";
import { fmtUsd } from "@/lib/hyperliquid";
import ScreenerTable from "@/components/ScreenerTable";
import { HypeMark } from "@/components/CoinIcon";
import ChartDrawer from "@/components/ChartDrawer";
import IntegrationsBar from "@/components/IntegrationsBar";
import SectorTape from "@/components/SectorTape";

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#18181b" />
        <path
          d="M14 44c7-1 9-16 16-17 6-.9 7 8 13 6 4-1.3 5-6 7-9"
          fill="none"
          stroke="#34d399"
          stroke-width="5"
          stroke-linecap="round"
        />
        <circle cx="50" cy="24" r="4" fill="#38bdf8" />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-zinc-50">
        OPENFLOW
      </span>
    </span>
  );
}

export default function HomePage() {
  const screener = useHyperliquidScreener();
  const [selected, setSelected] = useState("BTC");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  /* "/" focuses the quick search from anywhere. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selectedRow = useMemo(
    () => screener.rows.find((r) => r.coin === selected) ?? null,
    [screener.rows, selected],
  );

  const oiData = useMemo(
    () => screener.oiSeries(selected),
    // Recompute whenever a new poll lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screener, selected, screener.lastSync],
  );

  const pulseClass =
    screener.status === "live"
      ? "bg-emerald-400 pulse-live"
      : screener.status === "error"
        ? "bg-red-400"
        : "bg-amber-400";
  const statusLabel =
    screener.status === "live"
      ? "LIVE"
      : screener.status === "error"
        ? "RETRYING"
        : "CONNECTING";

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      {/* Top status bar */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[#27272a] bg-[#0c0c0e] px-4 py-2.5">
        <Logo />
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold tabular-nums tracking-wider text-zinc-400">
          <span className={`h-2 w-2 rounded-full ${pulseClass}`} aria-hidden="true" />
          {statusLabel}
          {screener.lastSync && (
            <span className="font-normal text-zinc-500">
              · synced{" "}
              {new Date(screener.lastSync).toLocaleTimeString("en-GB", {
                hour12: false,
              })}
            </span>
          )}
        </span>
        <span className="hidden items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-zinc-400 sm:inline-flex">
          <HypeMark size={16} />
          HYPERLIQUID PERPS
        </span>
        <div className="hidden items-center gap-5 font-mono text-xs tabular-nums md:flex">
          <span className="text-zinc-500">
            TOTAL OI{" "}
            <span className="font-semibold text-zinc-100">
              {fmtUsd(screener.totalOiUsd)}
            </span>
          </span>
          <span className="text-zinc-500">
            24H VOLUME{" "}
            <span className="font-semibold text-zinc-100">
              {fmtUsd(screener.totalVolumeUsd)}
            </span>
          </span>
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search asset"
            aria-label="Search asset"
            className="w-full rounded-lg border border-[#27272a] bg-[#18181b] py-2 pl-9 pr-9 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-400/50"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#27272a] bg-[#09090b] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
            /
          </kbd>
        </div>
      </header>

      <SectorTape rows={screener.rows} onSelectCoin={setSelected} />

      <IntegrationsBar />

      {/* Main split view */}
      <main className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
        <section
          aria-label="Momentum and open interest screener"
          className="flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-[#27272a] bg-[#18181b] lg:min-h-0 lg:flex-[7]"
        >
          <ScreenerTable
            rows={screener.rows}
            query={query}
            selected={selected}
            onSelect={setSelected}
          />
        </section>
        <aside
          aria-label="Coin terminal"
          className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-[#27272a] bg-[#18181b] lg:min-h-0 lg:flex-[3]"
        >
          <ChartDrawer row={selectedRow} oiData={oiData} rows={screener.rows} onSelectCoin={setSelected} />
        </aside>
      </main>
    </div>
  );
}
