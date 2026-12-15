"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useHyperliquidScreener } from "@/hooks/useHyperliquidScreener";
import PerpDangerScanner from "@/components/PerpDangerScanner";
import ThemeToggle from "@/components/ThemeToggle";

/**
 * /scanner — Perp Position & FOMO Risk Scanner on its own route.
 * Optional ?address=0x… prefills and auto-scans (sidebar quick-picks).
 */
function ScannerInner() {
  const params = useSearchParams();
  const address = params.get("address") ?? undefined;
  const screener = useHyperliquidScreener();
  const row = useMemo(
    () => screener.rows.find((r) => r.coin === "BTC") ?? screener.rows[0] ?? null,
    [screener.rows],
  );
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
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            Danger Scanner
          </span>
          <span className="ml-auto">
            <ThemeToggle />
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-2 py-2">
        {row ? (
          <PerpDangerScanner row={row} rows={screener.rows} initialAddress={address} />
        ) : (
          <p className="px-4 py-8 font-mono text-[12px] tabular-nums text-zinc-500">
            Loading markets…
          </p>
        )}
      </main>
    </div>
  );
}

export default function ScannerPage() {
  return (
    <Suspense fallback={null}>
      <ScannerInner />
    </Suspense>
  );
}
