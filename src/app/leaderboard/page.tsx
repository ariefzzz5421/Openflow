"use client";
import BrandLoader from "@/components/BrandLoader";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, Crown, Medal, Search, Trophy } from "lucide-react";
import { fmtUsd } from "@/lib/hyperliquid";
import ThemeToggle from "@/components/ThemeToggle";

/**
 * /leaderboard — Hyperliquid perps traders ranked by PnL window.
 * Data: /api/leaderboard (server-cached proxy of the public
 * stats-data.hyperliquid.xyz leaderboard). Click a row to open the
 * wallet tracking page. "Combined" sums the four published windows,
 * which overlap — labelled, not a single-period PnL.
 */

type WindowKey = "day" | "week" | "month" | "allTime" | "combined";
const WINDOWS: { key: WindowKey; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "allTime", label: "All-time" },
  { key: "combined", label: "Combined" },
];

interface Row {
  rank: number;
  address: string;
  displayName: string | null;
  accountValue: number;
  pnl: number;
  roi: number;
  vlm: number;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const signedUsd = (v: number) => `${v < 0 ? "-" : "+"}${fmtUsd(Math.abs(v))}`;

export default function LeaderboardPage() {
  const router = useRouter();
  const [windowKey, setWindowKey] = useState<WindowKey>("allTime");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [meta, setMeta] = useState<{ asOf: string | null; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/leaderboard?window=${windowKey}&limit=100&q=${encodeURIComponent(q.trim())}`,
          { signal: ctrl.signal },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Leaderboard unavailable");
        setRows(data.rows);
        setMeta({ asOf: data.asOf, total: data.totalTraders });
        setError(null);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Leaderboard unavailable");
        }
      }
    }, q ? 350 : 0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [windowKey, q]);

  const copy = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(address);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--of-bg)] text-zinc-100">
      <header className="border-b border-[var(--of-border)] bg-[var(--of-header)]">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-3 py-2.5">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 font-sans text-[12px] font-bold tracking-tight text-zinc-200 transition-colors hover:text-zinc-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Screener
          </Link>
          <span className="font-display text-[15px] font-bold tracking-tight text-zinc-50">
            OPENFLOW
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            <Trophy className="h-3.5 w-3.5 text-amber-400" strokeWidth={1.75} aria-hidden="true" />
            Leaderboard
          </span>
          <span className="ml-auto">
            <ThemeToggle />
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-3 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div
            className="flex shrink-0 rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] p-0.5"
            role="group"
            aria-label="PnL window"
          >
            {WINDOWS.map((w) => (
              <button
                key={w.key}
                type="button"
                aria-pressed={windowKey === w.key}
                onClick={() => setWindowKey(w.key)}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  windowKey === w.key
                    ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/40"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 sm:max-w-xs">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search address or name…"
              aria-label="Search leaderboard by address or name"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600"
            />
          </label>
        </div>

        <p className="mt-2 font-mono text-[10px] leading-snug tabular-nums text-zinc-600">
          Hyperliquid perps · source stats-data.hyperliquid.xyz
          {meta ? ` · ${meta.total.toLocaleString("en-US")} traders` : ""}
          {meta?.asOf
            ? ` · as of ${new Date(meta.asOf).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
            : ""}
          {windowKey === "combined"
            ? " · Combined = sum of day+week+month+all-time windows (they overlap; ROI shown is all-time)"
            : ""}
          {" · tap a row to track the wallet"}
        </p>

        {error && (
          <p className="mt-4 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 font-mono text-[12px] text-red-300">
            {error}
          </p>
        )}

        <div className="mt-3 min-w-0 overflow-hidden rounded-xl border border-[var(--of-border)]">
          <table className="w-full min-w-0 table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-9" />
              <col />
              <col className="hidden w-24 sm:table-column" />
              <col className="w-[92px]" />
              <col className="w-[68px]" />
              <col className="hidden w-24 md:table-column" />
            </colgroup>
            <thead>
              <tr className="border-b border-[var(--of-border)] bg-[var(--of-surface)] font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                <th className="px-2 py-2 font-bold">#</th>
                <th className="px-2 py-2 font-bold">Trader</th>
                <th className="hidden px-2 py-2 text-right font-bold sm:table-cell">Account</th>
                <th className="px-2 py-2 text-right font-bold">PnL</th>
                <th className="px-2 py-2 text-right font-bold">ROI</th>
                <th className="hidden px-3 py-2 text-right font-bold md:table-cell">Volume</th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((r) => (
                <tr
                  key={r.address}
                  onClick={() => router.push(`/wallet/${r.address}`)}
                  className={`cursor-pointer border-b border-[var(--of-border)]/60 transition-colors last:border-0 hover:bg-emerald-400/5 ${
                    r.rank === 1 ? "bg-amber-400/10 shadow-[inset_3px_0_0_#F59E0B]"
                    : r.rank === 2 ? "bg-zinc-300/10 shadow-[inset_3px_0_0_#D4D4D8]"
                    : r.rank === 3 ? "bg-orange-500/10 shadow-[inset_3px_0_0_#CD7F32]"
                    : r.rank <= 10 ? "bg-emerald-400/[0.04] shadow-[inset_3px_0_0_rgba(16,185,129,0.5)]" : ""
                  }`}
                  title={`Track ${r.address}`}
                >
                  <td className="px-2 py-2 font-mono text-[12px] font-bold tabular-nums text-zinc-400">
                    <span className="flex items-center gap-1">
                      {r.rank === 1 ? <Crown className="h-4 w-4 shrink-0 text-amber-400 drop-shadow-[0_0_6px_rgba(245,158,11,0.8)]" aria-label="Rank 1" />
                      : r.rank === 2 ? <Trophy className="h-4 w-4 shrink-0 text-zinc-300 drop-shadow-[0_0_6px_rgba(212,212,216,0.7)]" aria-label="Rank 2" />
                      : r.rank === 3 ? <Medal className="h-4 w-4 shrink-0 text-orange-400 drop-shadow-[0_0_6px_rgba(205,127,50,0.8)]" aria-label="Rank 3" /> : null}
                      <span className={r.rank <= 3 ? "text-zinc-50" : r.rank <= 10 ? "text-emerald-300" : ""}>{r.rank}</span>
                    </span>
                  </td>
                  <td className="min-w-0 px-2 py-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-mono text-[12px] font-semibold tabular-nums text-zinc-100">
                        {r.displayName ?? short(r.address)}
                      </span>
                      {r.displayName && (
                        <span className="hidden truncate font-mono text-[10px] tabular-nums text-zinc-600 min-[420px]:inline">
                          {short(r.address)}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={`Copy address ${r.address}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void copy(r.address);
                        }}
                        className="shrink-0 rounded p-1 text-zinc-500 transition-colors hover:text-emerald-300"
                      >
                        {copied === r.address ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </span>
                  </td>
                  <td className="hidden px-2 py-2 text-right font-mono text-[12px] tabular-nums text-zinc-300 sm:table-cell">
                    {fmtUsd(r.accountValue)}
                  </td>
                  <td
                    className={`px-2 py-2 text-right font-mono text-[12px] font-bold tabular-nums ${
                      r.pnl >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {signedUsd(r.pnl)}
                  </td>
                  <td
                    className={`px-2 py-2 text-right font-mono text-[12px] tabular-nums ${
                      r.roi >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {(r.roi * 100).toFixed(1)}%
                  </td>
                  <td className="hidden px-3 py-2 text-right font-mono text-[12px] tabular-nums text-zinc-400 md:table-cell">
                    {fmtUsd(r.vlm)}
                  </td>
                </tr>
              ))}
              {rows !== null && rows.length === 0 && !error && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center font-mono text-[12px] text-zinc-500">
                    No trader matches “{q}”.
                  </td>
                </tr>
              )}
              {rows === null && !error && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center font-mono text-[12px] tabular-nums text-zinc-500">
                    <BrandLoader compact />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
