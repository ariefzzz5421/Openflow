"use client";

import { use, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useHyperliquidScreener } from "@/hooks/useHyperliquidScreener";
import ChartDrawer from "@/components/ChartDrawer";
import ThemeToggle from "@/components/ThemeToggle";

/**
 * Per-asset endpoint: /asset/<id> — the full terminal for one market
 * (price chart, tracked OI, order book, calculators) on its own page.
 * HIP-3 ids contain a colon and arrive URL-encoded (xyz%3AGOLD).
 */
export default function AssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const coin = decodeURIComponent(id);
  const router = useRouter();
  const screener = useHyperliquidScreener();

  const row = useMemo(
    () => screener.rows.find((r) => r.coin === coin) ?? null,
    [screener.rows, coin],
  );

  const oiData = useMemo(
    () => screener.oiSeries(coin),
    // Recompute whenever a new poll lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screener, coin, screener.lastSync],
  );

  const goAsset = (c: string) =>
    router.push(`/asset/${encodeURIComponent(c)}`);

  const pulseClass =
    screener.status === "live"
      ? "bg-emerald-400 pulse-live"
      : screener.status === "error"
        ? "bg-red-400"
        : "bg-amber-400";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--of-bg)] text-zinc-100">
      {/* Top bar */}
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
          <span className="ml-auto flex items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-500">
            <span className={`h-2 w-2 rounded-full ${pulseClass}`} aria-hidden="true" />
            {screener.status === "live" ? "LIVE" : screener.status.toUpperCase()}
            {screener.lastSync &&
              ` · synced ${new Date(screener.lastSync).toLocaleTimeString("en-GB")}`}
          </span>
          <ThemeToggle />
        </div>
      </header>

      {/* Full asset terminal */}
      <main className="mx-auto w-full max-w-6xl flex-1 p-3">
        {row ? (
          <div className="overflow-hidden rounded-2xl border border-[var(--of-border)] bg-[var(--of-surface)]">
            <ChartDrawer
              row={row}
              oiData={oiData}
              rows={screener.rows}
              onSelectCoin={goAsset}
            />
          </div>
        ) : screener.rows.length === 0 ? (
          <div className="rounded-2xl border border-[var(--of-border)] bg-[var(--of-surface)] px-4 py-10 text-center">
            <p className="font-mono text-[13px] tabular-nums text-zinc-500">
              Loading {coin} market data…
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--of-border)] bg-[var(--of-surface)] px-4 py-10 text-center">
            <p className="font-sans text-[15px] font-bold tracking-tight text-zinc-200">
              Market not found
            </p>
            <p className="mt-1 font-mono text-[12px] tabular-nums text-zinc-500">
              {coin} is not an active Hyperliquid perp.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--of-border)] bg-[var(--of-bg)] px-3 py-2 font-sans text-[12px] font-bold tracking-tight text-zinc-200 transition-colors hover:text-zinc-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to screener
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
