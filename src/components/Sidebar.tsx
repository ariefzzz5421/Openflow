"use client";

import { useState } from "react";
import {
  Bitcoin,
  ChartCandlestick,
  Gem,
  LayoutGrid,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Star,
  TrendingUp,
  UserSearch,
  X,
} from "lucide-react";
import { fmtUsd } from "@/lib/hyperliquid";
import type { SectorKey } from "@/components/SectorOpenInterestChart";

export type HomeView = "markets" | "watchlist";

interface ProfileResult {
  source?: string;
  address?: string;
  handle?: string;
  accountValue?: number;
  totalMarginUsed?: number;
  positions?: {
    coin: string;
    side: string;
    sizeUsd: number;
    leverage: number | null;
    unrealizedPnl: number;
  }[];
  profile?: Record<string, unknown>;
  error?: string;
}

function ProfileSearch({ collapsed }: { collapsed: boolean }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProfileResult | null>(null);

  const search = async () => {
    if (!q.trim() || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/profile-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: q.trim() }),
      });
      setResult((await res.json()) as ProfileResult);
    } catch {
      setResult({ error: "Profile search failed — network error" });
    } finally {
      setBusy(false);
    }
  };

  if (collapsed) return null;
  return (
    <div className="min-w-0 px-3 pb-3">
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        <UserSearch className="h-3.5 w-3.5" aria-hidden="true" /> Profile Search
      </p>
      <div className="mt-2 flex min-w-0 gap-1.5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void search()}
          placeholder="@handle or 0x wallet"
          aria-label="Search trader profile by FOMO handle or wallet"
          className="min-w-0 flex-1 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-400/50"
        />
        <button
          type="button"
          onClick={() => void search()}
          disabled={busy}
          aria-label="Search profile"
          className="shrink-0 rounded-lg bg-emerald-500/90 p-2 text-white transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-zinc-600">
        FOMO has no official public API — handles use the unofficial FOMO API
        when a server key is set; 0x wallets read live Hyperliquid data.
      </p>
      {result && (
        <div className="mt-2 min-w-0 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] p-2.5">
          {result.error ? (
            <p className="text-[11px] leading-snug text-amber-300">{result.error}</p>
          ) : (
            <>
              <p className="truncate font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {result.source}
              </p>
              <p className="mt-1 truncate font-mono text-[11px] font-bold text-zinc-100">
                {result.handle ? `@${result.handle}` : result.address}
              </p>
              {typeof result.accountValue === "number" && (
                <p className="mt-1 font-mono text-[11px] tabular-nums text-zinc-400">
                  Account {fmtUsd(result.accountValue)} · Margin{" "}
                  {fmtUsd(result.totalMarginUsed ?? 0)}
                </p>
              )}
              {result.positions && result.positions.length > 0 ? (
                <ul className="mt-1.5 flex flex-col gap-1">
                  {result.positions.map((p) => (
                    <li
                      key={p.coin}
                      className="flex min-w-0 items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                    >
                      <span className={p.side === "LONG" ? "text-emerald-400" : "text-red-400"}>
                        {p.side} {p.coin}
                        {p.leverage ? ` ${p.leverage}x` : ""}
                      </span>
                      <span className="text-zinc-300">{fmtUsd(p.sizeUsd)}</span>
                    </li>
                  ))}
                </ul>
              ) : result.positions ? (
                <p className="mt-1 text-[11px] text-zinc-500">No open perp positions.</p>
              ) : null}
              {result.profile && (
                <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] text-zinc-400">
                  {JSON.stringify(result.profile, null, 1).slice(0, 1200)}
                </pre>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

const SECTOR_LINKS: { key: SectorKey | null; label: string; Icon: typeof Bitcoin; color: string }[] = [
  { key: null, label: "All Sectors", Icon: LayoutGrid, color: "#a1a1aa" },
  { key: "crypto", label: "Crypto", Icon: Bitcoin, color: "#10B981" },
  { key: "stocks", label: "Stocks & Indices", Icon: TrendingUp, color: "#3B82F6" },
  { key: "commodities", label: "Commodities", Icon: Gem, color: "#F59E0B" },
];

export default function Sidebar({
  view,
  onView,
  watchlistCount,
  sector,
  onSector,
  mobileOpen,
  onCloseMobile,
}: {
  view: HomeView;
  onView: (v: HomeView) => void;
  watchlistCount: number;
  sector: SectorKey | null;
  onSector: (s: SectorKey | null) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  const navBtn = (
    active: boolean,
    onClick: () => void,
    Icon: typeof Star,
    label: string,
    badge?: number,
    color?: string,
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
        className="h-4 w-4 shrink-0"
        style={color ? { color } : undefined}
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
        {navBtn(view === "markets", () => onView("markets"), ChartCandlestick, "Markets")}
        {navBtn(view === "watchlist", () => onView("watchlist"), Star, "Watchlist", watchlistCount)}
        {navBtn(false, () => { window.location.href = "/asset/BTC"; }, Radar, "Danger Scanner")}
      </nav>
      {!collapsed && (
        <p className="px-5 pb-1 pt-4 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
          Sectors
        </p>
      )}
      <nav aria-label="Sectors" className="flex flex-col gap-1 px-3">
        {SECTOR_LINKS.map((s) =>
          navBtn(sector === s.key && view === "markets", () => { onSector(s.key); onView("markets"); }, s.Icon, s.label, undefined, s.color),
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
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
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
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[var(--of-header)] shadow-2xl">
            <div className="flex items-center justify-between px-4 pt-3">
              <span className="font-display text-sm font-bold tracking-tight text-zinc-50">
                OPENFLOW
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close menu"
                className="rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-400"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {body}
          </aside>
        </div>
      )}
    </>
  );
}
