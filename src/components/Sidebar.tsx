"use client";

import { useState } from "react";
import {
  BarChart3,
  Bitcoin,
  Gem,
  LayoutGrid,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Star,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { fmtUsd } from "@/lib/hyperliquid";
import { SCANNER_QUICK_PICKS } from "@/lib/scanner-wallets";
import type { SectorKey } from "@/components/SectorOpenInterestChart";

export type HomeView = "markets" | "watchlist";

interface ProfileResult {
  address?: string;
  accountValue?: number;
  totalMarginUsed?: number;
  dangerScore?: number;
  badge?: string;
  status?: string | null;
  positions?: {
    coin: string;
    side: string;
    sizeUsd: number;
    leverage: number | null;
    unrealizedPnl: number;
  }[];
  error?: string;
}

const BADGE_STYLES: Record<string, string> = {
  SAFE: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/40",
  "LOW RISK": "bg-emerald-400/10 text-emerald-300 ring-emerald-400/40",
  MODERATE: "bg-amber-400/10 text-amber-300 ring-amber-400/40",
  "HIGH FOMO": "bg-orange-400/10 text-orange-300 ring-orange-400/40",
  "REKT IMMINENT": "bg-red-400/10 text-red-300 ring-red-400/50",
};

function ProfileSearch({ collapsed }: { collapsed: boolean }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProfileResult | null>(null);

  const search = async (address: string) => {
    const target = address.trim();
    if (!target || busy) return;
    setQ(target);
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(
        `/api/scanner/wallet?address=${encodeURIComponent(target)}`,
      );
      setResult((await res.json()) as ProfileResult);
    } catch {
      setResult({ error: "Wallet scan failed — network error" });
    } finally {
      setBusy(false);
    }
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
          onKeyDown={(e) => e.key === "Enter" && void search(q)}
          placeholder="Search 0x wallet address..."
          aria-label="Search Hyperliquid wallet address"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-400/50"
        />
        <button
          type="button"
          onClick={() => void search(q)}
          disabled={busy}
          aria-label="Scan wallet"
          className="shrink-0 rounded-lg bg-emerald-500/90 p-2 text-white transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Sample traders">
        {SCANNER_QUICK_PICKS.map((pick) => (
          <button
            key={pick.label}
            type="button"
            title={`${pick.blurb} · ${pick.address}`}
            disabled={busy}
            onClick={() => void search(pick.address)}
            className="rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] px-2 py-1 font-mono text-[10px] font-semibold text-zinc-400 transition-colors hover:border-emerald-400/40 hover:text-emerald-300 disabled:opacity-50"
          >
            {pick.label}
          </button>
        ))}
      </div>
      {result && (
        <div className="mt-2 min-w-0 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] p-2.5">
          {result.error ? (
            <p className="text-[11px] leading-snug text-amber-300">{result.error}</p>
          ) : (
            <>
              <p className="truncate font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Hyperliquid · live
              </p>
              <p className="mt-1 truncate font-mono text-[11px] font-bold text-zinc-100">
                {result.address}
              </p>
              {typeof result.dangerScore === "number" && (
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider ring-1 ${BADGE_STYLES[result.badge ?? ""] ?? BADGE_STYLES.MODERATE}`}
                  >
                    {result.badge}
                  </span>
                  <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-200">
                    Danger {result.dangerScore}/100
                  </span>
                </p>
              )}
              {typeof result.accountValue === "number" && (
                <p className="mt-1 font-mono text-[11px] tabular-nums text-zinc-400">
                  Account {fmtUsd(result.accountValue)} · Margin{" "}
                  {fmtUsd(result.totalMarginUsed ?? 0)}
                </p>
              )}
              {result.status ? (
                <p className="mt-1 text-[11px] font-semibold text-emerald-300">
                  {result.status}
                </p>
              ) : result.positions && result.positions.length > 0 ? (
                <ul className="mt-1.5 flex flex-col gap-1">
                  {result.positions.slice(0, 6).map((pos) => (
                    <li
                      key={pos.coin}
                      className="flex min-w-0 items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                    >
                      <span className={pos.side === "LONG" ? "text-emerald-400" : "text-red-400"}>
                        {pos.side}{" "}
                        {pos.coin.includes(":") ? pos.coin.split(":").slice(1).join(":") : pos.coin}
                        {pos.leverage ? ` ${pos.leverage}x` : ""}
                      </span>
                      <span className="text-zinc-300">{fmtUsd(pos.sizeUsd)}</span>
                    </li>
                  ))}
                  {result.positions.length > 6 && (
                    <li className="font-mono text-[10px] text-zinc-500">
                      +{result.positions.length - 6} more positions
                    </li>
                  )}
                </ul>
              ) : null}
            </>
          )}
        </div>
      )}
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
        {navBtn(false, () => { window.location.href = "/asset/BTC"; }, Radar, "Danger Scanner")}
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
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            {body}
          </aside>
        </div>
      )}
    </>
  );
}
