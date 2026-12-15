"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Radar, Search } from "lucide-react";
import {
  fetchCandles,
  fmtPrice,
  fmtUsd,
  fmtUsdFull,
  type AssetRow,
} from "@/lib/hyperliquid";
import {
  scoreWallet,
  type PerpPosition,
  type WalletSnapshot,
} from "@/lib/perp-scanner";
import { SCANNER_QUICK_PICKS } from "@/lib/scanner-wallets";

/**
 * Perp Position & FOMO Risk Scanner. Paste any 0x wallet to score its
 * live Hyperliquid perp positions (via /api/scanner/wallet), click a
 * verified-active sample trader quick-pick, or click a
 * clearly-labeled SAMPLE profile to see the scoring on demo data.
 * Sample profiles are synthetic — never presented as real whales.
 */

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

const BADGE_STYLES: Record<string, string> = {
  "LOW RISK": "bg-emerald-400/10 text-emerald-300 ring-emerald-400/40",
  MODERATE: "bg-amber-400/10 text-amber-300 ring-amber-400/40",
  "HIGH FOMO": "bg-orange-400/10 text-orange-300 ring-orange-400/40",
  "REKT IMMINENT": "bg-red-400/10 text-red-300 ring-red-400/50",
};

const SCORE_COLOR = (score: number) =>
  score >= 75 ? "#EF4444" : score >= 55 ? "#F97316" : score >= 30 ? "#F59E0B" : "#10B981";

function SpeedCounter({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{shown}</span>;
}

interface SampleProfile {
  id: string;
  label: string;
  blurb: string;
  build: (rows: AssetRow[], focus: AssetRow) => WalletSnapshot;
}

function demoPosition(
  row: AssetRow,
  opts: {
    side: "LONG" | "SHORT";
    sizeUsd: number;
    leverage: number;
    entryVsMarkPct: number;
    liqDistancePct: number;
    entryPercentile: number;
  },
): PerpPosition {
  const mark = row.markPx;
  const entry =
    opts.side === "LONG"
      ? mark * (1 - opts.entryVsMarkPct / 100)
      : mark * (1 + opts.entryVsMarkPct / 100);
  const range = mark * 0.12;
  const low = entry - (range * opts.entryPercentile) / 100;
  return {
    coin: row.coin,
    dex: row.dex,
    side: opts.side,
    sizeBase: opts.sizeUsd / mark,
    sizeUsd: opts.sizeUsd,
    leverage: opts.leverage,
    entryPx: entry,
    markPx: mark,
    liquidationPx:
      opts.side === "LONG"
        ? mark * (1 - opts.liqDistancePct / 100)
        : mark * (1 + opts.liqDistancePct / 100),
    marginUsed: opts.sizeUsd / opts.leverage,
    unrealizedPnl:
      opts.side === "LONG"
        ? opts.sizeUsd * (opts.entryVsMarkPct / 100)
        : -opts.sizeUsd * (opts.entryVsMarkPct / 100),
    fundingPct: row.fundingPct,
    high24h: low + range,
    low24h: low,
  };
}

const SAMPLES: SampleProfile[] = [
  {
    id: "sample-conservative",
    label: "SAMPLE A · Conservative whale",
    blurb: "Demo data · low leverage, wide liquidation buffer",
    build: (rows, focus) => {
      const second = rows.find((r) => r.coin !== focus.coin && r.assetClass === "Crypto") ?? focus;
      const positions = [
        demoPosition(focus, { side: "LONG", sizeUsd: 420_000, leverage: 3, entryVsMarkPct: 4, liqDistancePct: 28, entryPercentile: 45 }),
        demoPosition(second, { side: "LONG", sizeUsd: 260_000, leverage: 2, entryVsMarkPct: 2, liqDistancePct: 40, entryPercentile: 40 }),
      ];
      return {
        address: "SAMPLE A (demo)",
        accountValue: 900_000,
        totalMarginUsed: positions.reduce((a, p) => a + p.marginUsed, 0),
        positions,
        demo: true,
      };
    },
  },
  {
    id: "sample-fomo",
    label: "SAMPLE B · FOMO chaser",
    blurb: "Demo data · chased the top at high leverage",
    build: (_rows, focus) => {
      const positions = [
        demoPosition(focus, { side: "LONG", sizeUsd: 180_000, leverage: 20, entryVsMarkPct: -1.5, liqDistancePct: 3.8, entryPercentile: 96 }),
      ];
      return {
        address: "SAMPLE B (demo)",
        accountValue: 14_000,
        totalMarginUsed: positions.reduce((a, p) => a + p.marginUsed, 0),
        positions,
        demo: true,
      };
    },
  },
  {
    id: "sample-short-squeeze",
    label: "SAMPLE C · Short into strength",
    blurb: "Demo data · short near the lows, funding bleeding",
    build: (_rows, focus) => {
      const positions = [
        demoPosition(focus, { side: "SHORT", sizeUsd: 95_000, leverage: 12, entryVsMarkPct: -2, liqDistancePct: 6.5, entryPercentile: 6 }),
      ];
      return {
        address: "SAMPLE C (demo)",
        accountValue: 22_000,
        totalMarginUsed: positions.reduce((a, p) => a + p.marginUsed, 0),
        positions,
        demo: true,
      };
    },
  },
  {
    id: "sample-diversified",
    label: "SAMPLE D · Diversified book",
    blurb: "Demo data · three positions, moderate risk",
    build: (rows, focus) => {
      const others = rows.filter((r) => r.coin !== focus.coin).slice(0, 2);
      const positions = [
        demoPosition(focus, { side: "LONG", sizeUsd: 150_000, leverage: 8, entryVsMarkPct: 1, liqDistancePct: 11, entryPercentile: 68 }),
        ...others.map((r, i) =>
          demoPosition(r, {
            side: i === 0 ? "LONG" : "SHORT",
            sizeUsd: 90_000 - i * 30_000,
            leverage: 6,
            entryVsMarkPct: 0.5,
            liqDistancePct: 14,
            entryPercentile: 55,
          }),
        ),
      ];
      return {
        address: "SAMPLE D (demo)",
        accountValue: 120_000,
        totalMarginUsed: positions.reduce((a, p) => a + p.marginUsed, 0),
        positions,
        demo: true,
      };
    },
  },
];

export default function PerpDangerScanner({
  row,
  rows,
  initialAddress,
}: {
  row: AssetRow;
  rows: AssetRow[];
  initialAddress?: string;
}) {
  const [input, setInput] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blurTimer = useRef<number | null>(null);

  const result = useMemo(() => (wallet ? scoreWallet(wallet) : null), [wallet]);
  const autoScannedRef = useRef(false);

  const runSample = (sample: SampleProfile) => {
    setPreviewOpen(false);
    setError(null);
    setInput(sample.label);
    setWallet(sample.build(rows, row));
  };

  const scan = async (override?: string) => {
    const address = (override ?? input).trim();
    if (override) setInput(override);
    if (!ADDRESS_RE.test(address)) {
      setError("Enter a valid wallet address: 0x + 40 hex characters.");
      return;
    }
    setLoading(true);
    setError(null);
    setPreviewOpen(false);
    try {
      const res = await fetch(
        `/api/scanner/wallet?address=${encodeURIComponent(address)}`,
      );
      const data = (await res.json()) as {
        error?: string;
        rateLimited?: boolean;
        address?: string;
        accountValue?: number;
        totalMarginUsed?: number;
        positions?: (Omit<PerpPosition, "high24h" | "low24h"> & {
          change24hPct?: number | null;
        })[];
      };
      if (!res.ok || data.error) {
        throw new Error(
          data.rateLimited
            ? "Hyperliquid API rate limit — try a SAMPLE profile or retry shortly."
            : (data.error ?? "Scan failed"),
        );
      }
      /* Enrich with funding from the screener + 24h range from candles. */
      const positions: PerpPosition[] = await Promise.all(
        (data.positions ?? []).map(async (p) => {
          const market = rows.find((r) => r.coin === p.coin);
          let high24h: number | null = null;
          let low24h: number | null = null;
          try {
            const candles = await fetchCandles(p.coin, "1h", 24);
            if (candles.length > 0) {
              high24h = Math.max(...candles.map((c) => parseFloat(c.h)));
              low24h = Math.min(...candles.map((c) => parseFloat(c.l)));
            }
          } catch {
            /* FOMO factor falls back to neutral, labeled in the factor list */
          }
          return {
            ...p,
            fundingPct: p.fundingPct ?? (market ? market.fundingPct : null),
            high24h,
            low24h,
          };
        }),
      );
      setWallet({
        address: data.address ?? address,
        accountValue: data.accountValue ?? 0,
        totalMarginUsed: data.totalMarginUsed ?? 0,
        positions,
        demo: false,
      });
    } catch (err) {
      setWallet(null);
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setLoading(false);
    }
  };

  /* Prefill from /scanner?address=0x… — scan once markets are loaded. */
  useEffect(() => {
    if (!initialAddress || autoScannedRef.current || rows.length === 0) return;
    autoScannedRef.current = true;
    void scan(initialAddress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAddress, rows.length]);

  return (
    <section aria-label="Perp position and FOMO risk scanner" className="min-w-0 p-4">
      <h3 className="flex min-w-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
        <Radar className="h-4 w-4 text-orange-400" aria-hidden="true" />
        Perp Position &amp; FOMO Risk Scanner
      </h3>
      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
        Score any Hyperliquid wallet&apos;s open perp positions: liquidation
        distance 45% · margin &amp; leverage 35% · FOMO chase entry 20%.
      </p>

      {/* Search + live preview */}
      <div className="relative mt-3 min-w-0">
        <div className="flex min-w-0 gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Wallet address</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={() => {
                if (blurTimer.current) window.clearTimeout(blurTimer.current);
                setPreviewOpen(true);
              }}
              onBlur={() => {
                blurTimer.current = window.setTimeout(() => setPreviewOpen(false), 160);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void scan();
              }}
              placeholder="Search 0x wallet address..."
              spellCheck={false}
              autoComplete="off"
              className="w-full min-w-0 rounded-lg border border-[var(--of-border)] bg-[var(--of-bg)] py-2.5 pl-9 pr-3 font-mono text-[12px] tabular-nums text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-orange-400/50"
            />
          </label>
          <button
            type="button"
            onClick={() => void scan()}
            disabled={loading}
            className="shrink-0 rounded-lg bg-orange-500 px-4 py-2.5 font-display text-[12px] font-bold tracking-tight text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
          >
            {loading ? "Scanning…" : "Scan"}
          </button>
        </div>

        <div className="mt-2 flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Sample traders">
          {SCANNER_QUICK_PICKS.map((pick) => (
            <button
              key={pick.label}
              type="button"
              title={`${pick.blurb} · ${pick.address}`}
              disabled={loading}
              onClick={() => void scan(pick.address)}
              className="rounded-full border border-[var(--of-border)] bg-[var(--of-surface-2)] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-zinc-400 transition-colors hover:border-orange-400/40 hover:text-orange-300 disabled:opacity-50"
            >
              {pick.label}
            </button>
          ))}
          <span className="self-center font-mono text-[10px] text-zinc-600">
            sample traders · live data
          </span>
        </div>

        <AnimatePresence>
          {previewOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="absolute inset-x-0 top-full z-20 mt-2 min-w-0 overflow-hidden rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] shadow-2xl"
              role="listbox"
              aria-label="Sample profiles"
            >
              <p className="border-b border-[var(--of-border)] px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Live Search Preview · Sample profiles (demo data)
              </p>
              {SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => runSample(s)}
                  className="block w-full min-w-0 px-3 py-2.5 text-left transition-colors hover:bg-zinc-500/10"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-sans text-[13px] font-bold tracking-tight text-zinc-100">
                      {s.label}
                    </span>
                    <span className="shrink-0 rounded-full bg-amber-400/10 px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                      Sample
                    </span>
                  </span>
                  <span className="block truncate text-[11px] text-zinc-500">{s.blurb}</span>
                </button>
              ))}
              <p className="border-t border-[var(--of-border)] px-3 py-2 text-[11px] text-zinc-600">
                Or paste a real 0x address and press Scan for live positions.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {error && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-400/30 bg-red-400/[0.06] px-3 py-2 text-[12px] text-red-300" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {wallet && result && (
        <div className="mt-4 min-w-0">
          {/* Score header */}
          <div className="flex min-w-0 flex-wrap items-center gap-4 rounded-xl border border-[var(--of-border)] bg-[var(--of-inset)] p-4">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Danger Score
              </p>
              <p
                className="font-mono text-4xl font-bold leading-none tabular-nums"
                style={{ color: SCORE_COLOR(result.score) }}
              >
                <SpeedCounter value={result.score} />
                <span className="text-base text-zinc-600">/100</span>
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 font-sans text-[10px] font-bold tracking-wider ring-1 ${BADGE_STYLES[result.badge]}`}
                >
                  {result.badge}
                </span>
                {wallet.demo && (
                  <span className="rounded-md bg-amber-400/10 px-2 py-0.5 font-sans text-[10px] font-bold tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                    DEMO DATA
                  </span>
                )}
                <span className="min-w-0 truncate font-mono text-[11px] tabular-nums text-zinc-500">
                  {wallet.address}
                </span>
              </div>
              <div
                className="mt-2.5 h-2.5 w-full min-w-0 overflow-hidden rounded-full bg-zinc-500/15"
                role="img"
                aria-label={`Danger score ${result.score} of 100, ${result.badge}`}
              >
                <motion.div
                  initial={false}
                  animate={{ width: `${result.score}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 24 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: SCORE_COLOR(result.score) }}
                />
              </div>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
                Account {fmtUsd(wallet.accountValue)} · Margin used{" "}
                {fmtUsd(wallet.totalMarginUsed)} · {wallet.positions.length}{" "}
                open position{wallet.positions.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          {result.warnings.length > 0 && (
            <div className="mt-3 rounded-xl border border-orange-400/30 bg-orange-400/[0.06] px-3 py-2.5">
              {result.warnings.map((w) => (
                <p key={w} className="flex items-start gap-2 py-0.5 text-[12px] leading-relaxed text-orange-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                  {w}
                </p>
              ))}
            </div>
          )}

          {result.positions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.06] px-4 py-6 text-center text-[13px] font-semibold text-emerald-300">
              No Active Perp Positions · Safe (Score 0/100)
              <span className="mt-1 block font-mono text-[11px] font-normal tabular-nums text-zinc-400">
                Account balance {fmtUsd(wallet.accountValue)}
              </span>
            </p>
          ) : (
            <div className="mt-3 flex min-w-0 flex-col gap-3">
              {result.positions.map(({ position: p, score, liqDistancePct, factors }) => (
                <article
                  key={`${p.dex}-${p.coin}`}
                  className="min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-3"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-display text-[14px] font-bold tracking-tight text-zinc-50">
                      {p.coin.includes(":") ? p.coin.split(":").slice(1).join(":") : p.coin}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-sans text-[10px] font-bold tracking-wider ring-1 ${
                        p.side === "LONG"
                          ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/40"
                          : "bg-red-400/10 text-red-300 ring-red-400/40"
                      }`}
                    >
                      {p.side} {p.leverage}x
                    </span>
                    <span
                      className="ml-auto font-mono text-[13px] font-bold tabular-nums"
                      style={{ color: SCORE_COLOR(score) }}
                    >
                      {score}/100
                    </span>
                  </div>
                  <dl className="mt-2.5 grid min-w-0 grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[11px] tabular-nums sm:grid-cols-3">
                    {[
                      ["Size", fmtUsd(p.sizeUsd)],
                      ["Entry", fmtPrice(p.entryPx)],
                      ["Mark", fmtPrice(p.markPx)],
                      [
                        "Liquidation",
                        p.liquidationPx !== null
                          ? `${fmtPrice(p.liquidationPx)}${
                              liqDistancePct !== null
                                ? ` (${liqDistancePct.toFixed(2)}% away)`
                                : ""
                            }`
                          : "—",
                      ],
                      ["Margin", fmtUsd(p.marginUsed)],
                      [
                        "uPnL",
                        `${p.unrealizedPnl >= 0 ? "+" : "−"}${fmtUsdFull(Math.abs(p.unrealizedPnl))}`,
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-600">
                          {label}
                        </dt>
                        <dd className="truncate text-zinc-200">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3 flex min-w-0 flex-col gap-1.5">
                    {factors.map((f) => (
                      <div key={f.label} className="flex min-w-0 items-center gap-2">
                        <span className="w-[132px] shrink-0 truncate text-[10.5px] text-zinc-400">
                          {f.label} {f.weight}%
                        </span>
                        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-zinc-500/15">
                          <motion.div
                            initial={false}
                            animate={{ width: `${Math.round(f.points)}%` }}
                            transition={{ type: "spring", stiffness: 140, damping: 26 }}
                            className="h-full rounded-full"
                            style={{ backgroundColor: SCORE_COLOR(f.points) }}
                          />
                        </div>
                        <span className="hidden min-w-0 flex-1 truncate font-mono text-[10px] tabular-nums text-zinc-600 md:inline">
                          {f.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
