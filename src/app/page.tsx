"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, Search, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useHyperliquidScreener } from "@/hooks/useHyperliquidScreener";
import { fmtUsd } from "@/lib/hyperliquid";
import ScreenerTable from "@/components/ScreenerTable";
import { HypeMark } from "@/components/CoinIcon";
import IntegrationsBar from "@/components/IntegrationsBar";
import SectorTape from "@/components/SectorTape";
import ThemeToggle from "@/components/ThemeToggle";
import Sidebar, { type HomeView } from "@/components/Sidebar";
import { useWatchlist } from "@/hooks/useWatchlist";
import SectorOpenInterestChart, {
  type SectorKey,
} from "@/components/SectorOpenInterestChart";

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
  const router = useRouter();
  const goAsset = (coin: string) => {
    setSelected(coin);
    router.push(`/asset/${encodeURIComponent(coin)}`);
  };
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState<SectorKey | null>(null);
  const [view, setView] = useState<HomeView>("markets");
  const [mobileNav, setMobileNav] = useState(false);
  const watchlist = useWatchlist();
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

  return (
    <div className="flex min-h-dvh lg:h-dvh lg:overflow-hidden">
      <Sidebar
        view={view}
        onView={setView}
        watchlistCount={watchlist.coins.length}
        sector={sector}
        onSector={setSector}
        mobileOpen={mobileNav}
        onCloseMobile={() => setMobileNav(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
      {/* Top status bar */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--of-border)] bg-[var(--of-header)] px-4 py-2.5">
        <button
          type="button"
          onClick={() => setMobileNav(true)}
          aria-label="Open menu"
          className="rounded-lg border border-[var(--of-border)] p-2 text-zinc-400 md:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
        <Logo />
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
        <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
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
            className="w-full rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] py-2 pl-9 pr-9 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-400/50"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--of-border)] bg-[var(--of-bg)] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
            /
          </kbd>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <SectorTape rows={screener.rows} onSelectCoin={goAsset} />

      <SectorOpenInterestChart
        rows={screener.rows}
        activeSector={sector}
        onSelectSector={setSector}
      />

      {/* Screener — rows open the per-asset endpoint */}
      <main className="flex min-h-0 flex-1 flex-col p-3">
        <section
          aria-label="Momentum and open interest screener"
          className="flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-[var(--of-border)] bg-[var(--of-surface)] lg:min-h-0"
        >
          {view === "watchlist" && (
            <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-[var(--of-border)] px-4 py-2.5">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span className="font-display text-[13px] font-bold tracking-tight text-zinc-100">
                Watchlist
              </span>
              <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                {watchlist.coins.length} saved · local to this browser
              </span>
              <button
                type="button"
                onClick={() => setView("markets")}
                className="ml-auto rounded-full bg-zinc-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300 ring-1 ring-zinc-500/25 hover:text-zinc-50"
              >
                All markets
              </button>
            </div>
          )}
          <ScreenerTable
            rows={screener.rows}
            query={query}
            selected={selected}
            onSelect={goAsset}
            sector={view === "watchlist" ? null : sector}
            watchlistOnly={view === "watchlist"}
          />
        </section>
      </main>

      {/* Trade On wallet tape lives in the footer */}
      <footer className="shrink-0">
        <IntegrationsBar />
      </footer>
      </div>
    </div>
  );
}
