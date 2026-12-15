"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Gauge,
  History,
  LineChart,
  Radar,
  Search,
  Wallet,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { SCANNER_QUICK_PICKS } from "@/lib/scanner-wallets";

/**
 * /profile-search — paste any Hyperliquid 0x wallet and jump straight to
 * its live tracking page (/wallet/[address]): positions, PnL history and
 * FOMO / liquidation Danger Score.
 */

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const RECENT_KEY = "openflow-recent-wallets";

function short(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function ProfileSearchInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("address") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      if (raw) setRecent((JSON.parse(raw) as string[]).filter((a) => ADDRESS_RE.test(a)).slice(0, 5));
    } catch {
      /* private mode — recent list just stays empty */
    }
  }, []);

  const open = (value: string) => {
    const address = value.trim();
    if (!ADDRESS_RE.test(address)) {
      setError("Paste a full wallet address — 0x followed by 40 hex characters.");
      return;
    }
    setError(null);
    try {
      const next = [address, ...recent.filter((a) => a.toLowerCase() !== address.toLowerCase())].slice(0, 5);
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    router.push(`/wallet/${address}`);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setQ(text.trim());
        setError(null);
      }
    } catch {
      setError("Clipboard blocked by the browser — long-press the field and paste manually.");
    }
  };

  const valid = ADDRESS_RE.test(q.trim());

  return (
    <div className="flex min-h-screen flex-col bg-[var(--of-bg)] text-zinc-100">
      <header className="border-b border-[var(--of-border)] bg-[var(--of-header)]">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-3 py-2.5">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 text-[12px] font-bold text-zinc-200 transition-colors hover:text-zinc-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Screener
          </Link>
          <span className="font-display text-[15px] font-bold tracking-tight text-zinc-50">OPENFLOW</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            <Wallet className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
            Profile Search
          </span>
          <span className="ml-auto"><ThemeToggle /></span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl min-w-0 flex-1 flex-col justify-center px-3 py-10">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-400/10 ring-1 ring-emerald-400/30">
            <Radar className="h-7 w-7 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
            Track any Hyperliquid wallet
          </h1>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-zinc-400">
            Paste a 0x address to see its live perp positions, PnL history and
            FOMO / liquidation Danger Score.
          </p>
        </div>

        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            open(q);
          }}
        >
          <div
            className={`flex min-w-0 items-center gap-2 rounded-2xl border bg-[var(--of-surface)] p-2 shadow-sm transition-colors ${
              error
                ? "border-red-400/60"
                : valid
                  ? "border-emerald-400/60"
                  : "border-[var(--of-border)] focus-within:border-emerald-400/50"
            }`}
          >
            <Search className="ml-1.5 h-5 w-5 shrink-0 text-zinc-500" strokeWidth={1.75} aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setError(null);
              }}
              placeholder="Paste 0x wallet address…"
              aria-label="Hyperliquid wallet address"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              className="min-w-0 flex-1 bg-transparent font-mono text-[13px] tabular-nums text-zinc-100 outline-none placeholder:text-zinc-600 sm:text-sm"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setError(null);
                }}
                aria-label="Clear address"
                className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition-colors hover:text-zinc-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={paste}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--of-border)] px-2.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300 transition-colors hover:border-emerald-400/40 hover:text-emerald-300"
            >
              <ClipboardPaste className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Paste</span>
            </button>
            <button
              type="submit"
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-[13px] font-bold text-white transition-colors hover:bg-emerald-400"
            >
              Scan
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-center font-mono text-[11px] text-red-400">{error}</p>
          ) : (
            <p className="mt-2 text-center font-mono text-[11px] tabular-nums text-zinc-600">
              {valid ? "Address looks valid — hit Scan." : "0x + 40 hex characters · read-only · live Hyperliquid data"}
            </p>
          )}
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          <span className="flex items-center gap-1.5 rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1">
            <Wallet className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} aria-hidden="true" /> Live positions
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1">
            <LineChart className="h-3.5 w-3.5 text-sky-400" strokeWidth={1.75} aria-hidden="true" /> PnL history
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1">
            <Gauge className="h-3.5 w-3.5 text-amber-400" strokeWidth={1.75} aria-hidden="true" /> Danger Score
          </span>
        </div>

        <p className="mt-8 text-center font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
          Or try a sample trader
        </p>
        <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-3">
          {SCANNER_QUICK_PICKS.map((pick) => (
            <button
              key={pick.label}
              type="button"
              onClick={() => open(pick.address)}
              className="group min-w-0 rounded-2xl border border-[var(--of-border)] bg-[var(--of-surface)] p-3 text-left transition-colors hover:border-emerald-400/50"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-[13px] font-bold text-zinc-100">{pick.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-colors group-hover:text-emerald-400" aria-hidden="true" />
              </span>
              <span className="mt-1 block text-[11px] leading-snug text-zinc-500">{pick.blurb}</span>
              <span className="mt-2 block font-mono text-[11px] tabular-nums text-zinc-400">{short(pick.address)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-center font-mono text-[10px] text-zinc-600">
          Sample traders · positions read live, may have changed since listing
        </p>

        {recent.length > 0 && (
          <>
            <p className="mt-8 flex items-center justify-center gap-1.5 text-center font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
              <History className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" /> Recent searches
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {recent.map((address) => (
                <button
                  key={address}
                  type="button"
                  title={address}
                  onClick={() => open(address)}
                  className="rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1 font-mono text-[11px] tabular-nums text-zinc-400 transition-colors hover:border-emerald-400/40 hover:text-emerald-300"
                >
                  {short(address)}
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function ProfileSearchPage() {
  return (
    <Suspense fallback={null}>
      <ProfileSearchInner />
    </Suspense>
  );
}
