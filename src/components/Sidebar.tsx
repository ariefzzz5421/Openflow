"use client";

import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Bitcoin,
  Gem,
  LayoutGrid,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Star,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { SCANNER_QUICK_PICKS } from "@/lib/scanner-wallets";
import type { SectorKey } from "@/components/SectorOpenInterestChart";

export type HomeView = "markets" | "watchlist";

function ProfileSearch({ collapsed }: { collapsed: boolean }) {
  const [q, setQ] = useState("");
  const search = (address: string) => {
    const target = address.trim();
    if (!target) return;
    window.location.href = `/wallet/${encodeURIComponent(target)}`;
  };
  if (collapsed) return null;
  return (
    <div className="min-w-0 px-3 pb-3">
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" /> Profile Search
      </p>
      <div className="mt-2 flex min-w-0 gap-1.5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search(q)}
          placeholder="Search 0x wallet address..."
          aria-label="Search Hyperliquid wallet address"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-400/50"
        />
        <button
          type="button"
          onClick={() => search(q)}
          aria-label="Open wallet in Danger Scanner"
          className="shrink-0 rounded-lg bg-emerald-500/90 p-2 text-white transition-colors hover:bg-emerald-400"
        >
          <Search className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Sample traders">
        {SCANNER_QUICK_PICKS.map((pick) => (
          <button
            key={pick.label}
            type="button"
            title={`${pick.blurb} · ${pick.address}`}
            onClick={() => search(pick.address)}
            className="rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] px-2 py-1 font-mono text-[10px] font-semibold text-zinc-400 transition-colors hover:border-emerald-400/40 hover:text-emerald-300"
          >
            {pick.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const SECTOR_LINKS: { key: SectorKey | null; label: string; Icon: typeof Bitcoin }[] = [
  { key: null, label: "All Sectors", Icon: LayoutGrid },
  { key: "crypto", label: "Crypto", Icon: Bitcoin },
  { key: "stocks", label: "Stocks & Indices", Icon: TrendingUp },
  { key: "commodities", label: "Commodities", Icon: Gem },
];

export default function Sidebar({
  view,
  onView,
  watchlistCount,
  sector,
  onSector,
  mobileOpen,
  onCloseMobile,
  mobileSearch,
}: {
  view: HomeView;
  onView: (v: HomeView) => void;
  watchlistCount: number;
  sector: SectorKey | null;
  onSector: (s: SectorKey | null) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  mobileSearch?: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);

  const navBtn = (
    active: boolean,
    onClick: () => void,
    Icon: typeof Star,
    label: string,
    badge?: number,
  ) => (
    <button
      type="button"
      aria-pressed={active}
      title={label}
      onClick={() => {
        onClick();
        onCloseMobile();
      }}
      className={`flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold transition-colors ${
        active
          ? "bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-400/30"
          : "text-zinc-400 hover:bg-zinc-500/10 hover:text-zinc-100"
      } ${collapsed ? "justify-center px-0" : ""}`}
    >
      <Icon
        className={`h-[18px] w-[18px] shrink-0 ${active ? "text-emerald-400" : "text-zinc-500"}`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && badge !== undefined && (
        <span className="ml-auto rounded-full bg-zinc-500/15 px-1.5 py-px font-mono text-[10px] tabular-nums text-zinc-400">
          {badge}
        </span>
      )}
    </button>
  );

  const body = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto py-3">
      <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
        {navBtn(view === "markets", () => onView("markets"), BarChart3, "Markets")}
        {navBtn(view === "watchlist", () => onView("watchlist"), Star, "Watchlist", watchlistCount)}
        {navBtn(false, () => { window.location.href = "/scanner"; }, Radar, "Danger Scanner")}
        {navBtn(false, () => { window.location.href = "/leaderboard"; }, Trophy, "Leaderboard")}
        {navBtn(false, () => { window.location.href = "/news"; }, Newspaper, "News")}
      </nav>
      {!collapsed && (
        <p className="px-5 pb-1 pt-4 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
          Sectors
        </p>
      )}
      <nav aria-label="Sectors" className="flex flex-col gap-1 px-3">
        {SECTOR_LINKS.map((s) =>
          navBtn(sector === s.key && view === "markets", () => { onSector(s.key); onView("markets"); }, s.Icon, s.label),
        )}
      </nav>
      <div className="mt-4 border-t border-[var(--of-border)] pt-3">
        <ProfileSearch collapsed={collapsed} />
      </div>
      {!collapsed && (
        <p className="mt-auto px-5 pt-3 text-[10px] leading-snug text-zinc-600">
          Watchlist is local to this browser. Account sync setup comes later.
        </p>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[var(--of-border)] bg-[var(--of-header)] transition-[width] duration-200 md:flex ${
          collapsed ? "w-14" : "w-60"
        }`}
        aria-label="Sidebar"
      >
        <div className={`flex items-center px-3 pt-3 ${collapsed ? "justify-center" : "justify-end"}`}>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-500 transition-colors hover:text-zinc-100"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
        {body}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={onCloseMobile}
            className="absolute inset-0 bg-black/60"
          />
          <aside className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col border-l border-[var(--of-border)] bg-[var(--of-header)] shadow-2xl">
            <div className="flex items-center justify-between px-4 pt-3">
              <span className="font-display text-sm font-bold tracking-tight text-zinc-50">
                OPENFLOW
              </span>
              <span className="flex items-center gap-2">
                <ThemeToggle />
                <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close menu"
                className="rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-400"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </span>
            </div>
            {mobileSearch && <div className="px-3 pt-3">{mobileSearch}</div>}
            {body}
          </aside>
        </div>
      )}
    </>
  );
}
