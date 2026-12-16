"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Check, ExternalLink, Maximize2, Wallet, X } from "lucide-react";
import CoinIcon from "@/components/CoinIcon";
import ThemeToggle from "@/components/ThemeToggle";
import { fetchCandles, fmtPct, fmtPrice, fmtUsd, fmtUsdFull } from "@/lib/hyperliquid";
import { scorePosition, scoreWallet, type PerpPosition } from "@/lib/perp-scanner";

/**
 * /wallet/<address> — live tracking page for one Hyperliquid wallet:
 * account summary, open positions with per-position price mini-charts
 * (entry + liquidation lines), real PnL history from the public
 * portfolio endpoint, and the FOMO danger score with factor breakdown.
 * Auto-refreshes every 15s. Shareable URL per address.
 */

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

interface WalletData {
  address: string;
  accountValue: number;
  totalMarginUsed: number;
  positions: PerpPosition[];
  dangerScore: number;
  badge: string;
  status: string | null;
  warnings: string[];
  portfolio: { period: string; pnl: [number, number][]; accountValue: [number, number][] }[];
  error?: string;
}

function MoneyCounter({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{fmtUsdFull(shown)}</span>;
}

interface ChartPoint {
  t: number;
  v: number;
}

/**
 * Interactive mini line chart: touch/mouse scrub crosshair with tooltip
 * (time + value + optional vs-entry %). `touch-pan-y` keeps vertical
 * page scroll native — only horizontal scrubbing is captured.
 * Entry/Liq labels are HTML chips clamped inside the chart, never clipped.
 */
function LineChart({
  points,
  color,
  height = 96,
  lines,
  formatValue,
  vsEntryPx,
  onTap,
  tapLabel,
}: {
  points: ChartPoint[];
  color: string;
  height?: number;
  lines?: { value: number; color: string; label: string }[];
  formatValue: (v: number) => string;
  vsEntryPx?: number;
  onTap?: () => void;
  tapLabel?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  if (points.length < 2)
    return <p className="font-mono text-[11px] text-zinc-600">No chart data</p>;
  const all = [...points.map((p) => p.v), ...(lines ?? []).map((l) => l.value)];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const W = 320;
  const y = (v: number) => 8 + (1 - (v - min) / span) * (height - 16);
  const xPct = (i: number) => (i / (points.length - 1)) * 100;
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${((i / (points.length - 1)) * W).toFixed(1)},${y(p.v).toFixed(1)}`)
    .join(" ");

  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setActive(Math.round(ratio * (points.length - 1)));
  };
  const cur = active !== null ? points[active] : null;
  const vsEntry =
    cur && vsEntryPx && vsEntryPx > 0 ? ((cur.v - vsEntryPx) / vsEntryPx) * 100 : null;

  return (
    <div
      className="relative min-w-0 touch-pan-y select-none"
      style={{ height }}
      role="img"
      aria-label={tapLabel ?? "Interactive chart — scrub to inspect values"}
      onPointerDown={(e) => {
        downRef.current = { x: e.clientX, y: e.clientY };
        scrub(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" || e.buttons > 0) scrub(e);
      }}
      onPointerLeave={() => setActive(null)}
      onPointerUp={(e) => {
        const down = downRef.current;
        downRef.current = null;
        if (
          onTap &&
          down &&
          Math.abs(e.clientX - down.x) < 6 &&
          Math.abs(e.clientY - down.y) < 6
        ) {
          onTap();
        }
      }}
    >
      <svg viewBox={`0 0 ${W} ${height}`} className="h-full w-full" preserveAspectRatio="none" aria-hidden="true">
        {(lines ?? []).map((l) => (
          <line
            key={l.label}
            x1="0" x2={W} y1={y(l.value)} y2={y(l.value)}
            stroke={l.color} strokeWidth="1" strokeDasharray="4 3" opacity="0.8"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path d={`${path} L${W},${height} L0,${height} Z`} fill={color} opacity="0.12" />
        <path d={path} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        {cur && active !== null && (
          <line
            x1={(active / (points.length - 1)) * W}
            x2={(active / (points.length - 1)) * W}
            y1="0" y2={height}
            stroke="#e4e4e7" strokeWidth="1" opacity="0.55"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {/* Entry / Liq labels: HTML chips clamped inside the chart */}
      {(lines ?? []).map((l) => (
        <span
          key={l.label}
          className="pointer-events-none absolute right-1 -translate-y-1/2 whitespace-nowrap rounded px-1 py-px font-mono text-[9px] font-bold tabular-nums"
          style={{
            top: Math.min(height - 9, Math.max(9, y(l.value))),
            color: l.color,
            backgroundColor: "var(--of-surface-2)",
            boxShadow: `inset 0 0 0 1px ${l.color}55`,
          }}
        >
          {l.label} {fmtPrice(l.value)}
        </span>
      ))}

      {cur && active !== null && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
            style={{ left: `${xPct(active)}%`, top: y(cur.v), backgroundColor: color }}
          />
          <span
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--of-border)] bg-[var(--of-header)] px-2 py-1 font-mono text-[10px] font-semibold tabular-nums text-zinc-100 shadow-lg"
            style={{ left: `${Math.min(82, Math.max(18, xPct(active)))}%` }}
          >
            {new Date(cur.t).toLocaleString("en-GB", {
              day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
            })}
            {" · "}
            {formatValue(cur.v)}
            {vsEntry !== null && (
              <span className={vsEntry >= 0 ? "text-emerald-400" : "text-red-400"}>
                {" "}({vsEntry >= 0 ? "+" : ""}{vsEntry.toFixed(2)}% vs entry)
              </span>
            )}
          </span>
        </>
      )}
    </div>
  );
}

function PositionChart({ pos, height = 84, onOpen }: { pos: PerpPosition; height?: number; onOpen?: () => void }) {
  const [points, setPoints] = useState<ChartPoint[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchCandles(pos.coin, "1h", 48)
      .then((c) => {
        if (!cancelled)
          setPoints(
            c
              .map((x) => ({ t: x.t, v: parseFloat(x.c) }))
              .filter((p) => Number.isFinite(p.v)),
          );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pos.coin]);
  const up = pos.unrealizedPnl >= 0;
  const bare = pos.coin.includes(":") ? pos.coin.split(":").slice(1).join(":") : pos.coin;
  return (
    <div className="relative min-w-0">
      <LineChart
        points={points}
        color={up ? "#10B981" : "#EF4444"}
        height={height}
        formatValue={(v) => fmtPrice(v)}
        vsEntryPx={pos.entryPx}
        onTap={onOpen}
        tapLabel={`${bare} price chart — scrub to inspect, tap for position detail`}
        lines={[
          { value: pos.entryPx, color: "#38bdf8", label: "Entry" },
          ...(pos.liquidationPx
            ? [{ value: pos.liquidationPx, color: "#EF4444", label: "Liq" }]
            : []),
        ]}
      />
      <Link
        href={`/asset/${encodeURIComponent(pos.coin)}`}
        aria-label={`Open ${bare} asset page`}
        className="absolute right-1 top-1 rounded-md border border-[var(--of-border)] bg-[var(--of-header)]/80 p-1 text-zinc-400 transition-colors hover:text-zinc-100"
      >
        <Maximize2 className="h-3 w-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

export default function WalletPage({ params }: { params: Promise<{ address: string }> }) {
  const { address: raw } = use(params);
  const address = decodeURIComponent(raw);
  const valid = ADDRESS_RE.test(address);
  const [data, setData] = useState<WalletData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [period, setPeriod] = useState("week");
  const [enriched, setEnriched] = useState<PerpPosition[] | null>(null);
  const [selectedCoin, setSelectedCoin] = useState<string | null>(null);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/scanner/wallet?address=${encodeURIComponent(address)}`);
        const json = (await res.json()) as WalletData;
        if (cancelled) return;
        if (!res.ok || json.error) setError(json.error ?? "Scan failed");
        else {
          setError(null);
          setData(json);
          /* Enrich 24h range for FOMO factor. */
          const positions = await Promise.all(
            json.positions.map(async (p) => {
              try {
                const c = await fetchCandles(p.coin, "1h", 24);
                if (c.length)
                  return {
                    ...p,
                    high24h: Math.max(...c.map((x) => parseFloat(x.h))),
                    low24h: Math.min(...c.map((x) => parseFloat(x.l))),
                  };
              } catch { /* neutral */ }
              return p;
            }),
          );
          if (!cancelled) setEnriched(positions);
        }
      } catch {
        if (!cancelled) setError("Network error — retrying automatically");
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [address, valid]);

  const scored = useMemo(() => {
    if (!data) return null;
    return scoreWallet({
      address,
      accountValue: data.accountValue,
      totalMarginUsed: data.totalMarginUsed,
      positions: enriched ?? data.positions,
      demo: false,
    });
  }, [data, enriched, address]);

  const totalUpnl = data?.positions.reduce((s, p) => s + p.unrealizedPnl, 0) ?? 0;
  const pnlSeries = data?.portfolio.find((p) => p.period === period) ?? data?.portfolio[0];
  const score = data && data.positions.length === 0 ? 0 : (scored?.score ?? data?.dangerScore ?? 0);
  const scoreColor = score >= 75 ? "#EF4444" : score >= 55 ? "#F97316" : score >= 30 ? "#F59E0B" : "#10B981";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--of-bg)] text-zinc-100">
      <header className="border-b border-[var(--of-border)] bg-[var(--of-header)]">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-3 py-2.5">
          <Link href="/" className="flex items-center gap-1.5 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 text-[12px] font-bold text-zinc-200 hover:text-zinc-50">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Screener
          </Link>
          <span className="font-display text-[15px] font-bold tracking-tight text-zinc-50">OPENFLOW</span>
          <Link href="/profile-search" className="hidden items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-200 sm:inline-flex">
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Profile Search
          </Link>
          <span className="ml-auto"><ThemeToggle /></span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-4">
        {!valid ? (
          <div className="rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-6 text-center">
            <p className="font-display text-lg font-bold text-zinc-50">Invalid wallet address</p>
            <p className="mt-2 break-all font-mono text-[12px] text-zinc-500">{address}</p>
            <p className="mt-2 text-[13px] text-zinc-400">
              Address must be 0x followed by 40 hex characters.{" "}
              <Link href="/profile-search" className="font-semibold text-emerald-400 hover:underline">Open Profile Search</Link>
            </p>
          </div>
        ) : (
          <>
            {/* Address header */}
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-all font-mono text-[15px] font-bold tabular-nums text-zinc-50 sm:text-lg">
                {address}
              </h1>
              <button
                type="button"
                aria-label="Copy address"
                onClick={() => {
                  void navigator.clipboard?.writeText(address);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
                className="shrink-0 rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-400 hover:text-zinc-100"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              </button>
              <a
                href={`https://hypurrscan.io/address/${address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--of-border)] px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-100"
              >
                Explorer <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live · refresh 15s
              </span>
            </div>

            {error && (
              <p className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[12px] font-semibold text-amber-300">{error}</p>
            )}
            {!data && !error && (
              <p className="mt-8 font-mono text-[12px] tabular-nums text-zinc-500">Scanning wallet on Hyperliquid…</p>
            )}

            {data && (
              <>
                {/* Summary + danger */}
                <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
                  {[
                    { label: "Account Value", value: <MoneyCounter value={data.accountValue} /> },
                    { label: "Margin Used", value: <MoneyCounter value={data.totalMarginUsed} /> },
                    {
                      label: "Unrealized PnL",
                      value: (
                        <span className={totalUpnl >= 0 ? "text-emerald-400" : "text-red-400"}>
                          {totalUpnl >= 0 ? "+" : "−"}{fmtUsdFull(Math.abs(totalUpnl)).replace("$", "$")}
                        </span>
                      ),
                    },
                    { label: "Open Positions", value: <span className="tabular-nums">{data.positions.length}</span> },
                  ].map((c) => (
                    <div key={c.label} className="min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">{c.label}</p>
                      <p className="mt-1 truncate font-mono text-lg font-bold tabular-nums text-zinc-50">{c.value}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
                  {/* Danger score */}
                  <section aria-label="Danger score" className="min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-[13px] font-bold uppercase tracking-wider text-zinc-200">
                        FOMO &amp; Liquidation Danger
                      </h2>
                      <span className="rounded-md px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider ring-1" style={{ color: scoreColor, boxShadow: `inset 0 0 0 1px ${scoreColor}66` }}>
                        {data.positions.length === 0 ? "SAFE" : (scored?.badge ?? data.badge)}
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-4xl font-bold tabular-nums" style={{ color: scoreColor }}>
                      {score}<span className="text-base text-zinc-500">/100</span>
                    </p>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-zinc-500/15">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${score}%`, backgroundColor: scoreColor }} />
                    </div>
                    {data.status && <p className="mt-2 text-[12px] font-semibold text-emerald-300">{data.status}</p>}
                    {(scored?.warnings ?? data.warnings).map((w) => (
                      <p key={w} className="mt-1.5 text-[12px] font-semibold text-amber-300">⚠ {w}</p>
                    ))}
                    {scored && scored.positions.length > 0 && (
                      <ul className="mt-3 flex flex-col gap-1.5">
                        {scored.positions[0].factors.map((f) => (
                          <li key={f.label} className="flex min-w-0 items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
                            <span className="min-w-0 truncate text-zinc-400">{f.label} · {f.detail}</span>
                            <span className="shrink-0 font-bold text-zinc-200">{f.points.toFixed(0)} pts</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* PnL history (real, public portfolio endpoint) */}
                  <section aria-label="PnL history" className="min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-[13px] font-bold uppercase tracking-wider text-zinc-200">PnL History</h2>
                      <div className="ml-auto flex gap-1" role="group" aria-label="PnL period">
                        {data.portfolio.map((p) => (
                          <button
                            key={p.period}
                            type="button"
                            aria-pressed={period === p.period}
                            onClick={() => setPeriod(p.period)}
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ring-1 transition-colors ${period === p.period ? "bg-zinc-100 text-zinc-900 ring-zinc-100" : "text-zinc-400 ring-zinc-500/30 hover:text-zinc-100"}`}
                          >
                            {p.period === "allTime" ? "All" : p.period}
                          </button>
                        ))}
                      </div>
                    </div>
                    {pnlSeries && pnlSeries.pnl.length > 1 ? (
                      <>
                        <p className={`mt-2 font-mono text-xl font-bold tabular-nums ${pnlSeries.pnl[pnlSeries.pnl.length - 1][1] >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {pnlSeries.pnl[pnlSeries.pnl.length - 1][1] >= 0 ? "+" : "−"}
                          {fmtUsdFull(Math.abs(pnlSeries.pnl[pnlSeries.pnl.length - 1][1]))}
                        </p>
                        <LineChart
                          points={pnlSeries.pnl.map(([t, v]) => ({ t, v }))}
                          color={pnlSeries.pnl[pnlSeries.pnl.length - 1][1] >= 0 ? "#10B981" : "#EF4444"}
                          height={110}
                          formatValue={(v) => `${v >= 0 ? "+" : "−"}${fmtUsdFull(Math.abs(v))}`}
                          tapLabel="PnL history chart — scrub to inspect values"
                        />
                      </>
                    ) : (
                      <p className="mt-3 font-mono text-[11px] text-zinc-600">No PnL history returned for this wallet.</p>
                    )}
                    <p className="mt-1 font-mono text-[10px] text-zinc-600">Source: Hyperliquid public portfolio API</p>
                  </section>
                </div>

                {/* Positions */}
                <h2 className="mt-5 font-display text-[13px] font-bold uppercase tracking-wider text-zinc-200">
                  Positions ({data.positions.length})
                </h2>
                {data.positions.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-4 text-[13px] text-zinc-400">
                    No active perp positions. Account value {fmtUsd(data.accountValue)}.
                  </p>
                ) : (
                  <div className="mt-2 grid min-w-0 gap-3 md:grid-cols-2">
                    {data.positions.map((pos) => {
                      const bare = pos.coin.includes(":") ? pos.coin.split(":").slice(1).join(":") : pos.coin;
                      const upnlPct = pos.marginUsed > 0 ? (pos.unrealizedPnl / pos.marginUsed) * 100 : null;
                      const liqDist =
                        pos.liquidationPx && pos.markPx > 0
                          ? (Math.abs(pos.markPx - pos.liquidationPx) / pos.markPx) * 100
                          : null;
                      return (
                        <article key={`${pos.dex}-${pos.coin}`} className="min-w-0 cursor-pointer rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-3 transition-colors hover:border-emerald-400/40" onClick={() => setSelectedCoin(`${pos.dex}-${pos.coin}`)} role="button" tabIndex={0} aria-label={`Open ${bare} position detail`} onKeyDown={(e) => { if (e.key === "Enter") setSelectedCoin(`${pos.dex}-${pos.coin}`); }}>
                          <div className="flex min-w-0 items-center gap-2">
                            <CoinIcon coin={pos.coin} size={22} />
                            <span className="truncate font-display text-[15px] font-bold text-zinc-50">{bare}</span>
                            <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${pos.side === "LONG" ? "bg-emerald-400/10 text-emerald-300" : "bg-red-400/10 text-red-300"}`}>
                              {pos.side} {pos.leverage}x
                            </span>
                            <span className={`ml-auto shrink-0 text-right font-mono text-[13px] font-bold tabular-nums ${pos.unrealizedPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                              {pos.unrealizedPnl >= 0 ? "+" : "−"}{fmtUsd(Math.abs(pos.unrealizedPnl))}
                              {upnlPct !== null && <span className="block text-[10px] font-semibold">{fmtPct(upnlPct)}</span>}
                            </span>
                          </div>
                          <div className="mt-2">
                            <PositionChart pos={pos} onOpen={() => setSelectedCoin(`${pos.dex}-${pos.coin}`)} />
                          </div>
                          <dl className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                            {[
                              ["Size", fmtUsd(pos.sizeUsd)],
                              ["Entry", fmtPrice(pos.entryPx)],
                              ["Mark", fmtPrice(pos.markPx)],
                              ["Liq", pos.liquidationPx ? fmtPrice(pos.liquidationPx) : "—"],
                              ["Liq Dist", liqDist !== null ? `${liqDist.toFixed(1)}%` : "—"],
                              ["Funding", pos.fundingPct !== null ? fmtPct(pos.fundingPct, 4) : "—"],
                            ].map(([k, v]) => (
                              <div key={k} className="min-w-0">
                                <dt className="text-[9px] font-bold uppercase tracking-wider text-zinc-600">{k}</dt>
                                <dd className={`truncate font-semibold ${k === "Liq Dist" && liqDist !== null && liqDist < 5 ? "text-red-400" : "text-zinc-200"}`}>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}

                {selectedCoin && data && (() => {
                  const pos = (enriched ?? data.positions).find((x) => `${x.dex}-${x.coin}` === selectedCoin) ?? data.positions.find((x) => `${x.dex}-${x.coin}` === selectedCoin);
                  if (!pos) return null;
                  const bare = pos.coin.includes(":") ? pos.coin.split(":").slice(1).join(":") : pos.coin;
                  const ps = scorePosition(pos, { accountValue: data.accountValue, totalNotionalUsd: data.positions.reduce((a, x) => a + x.sizeUsd, 0) });
                  const roe = pos.marginUsed > 0 ? (pos.unrealizedPnl / pos.marginUsed) * 100 : null;
                  const liqDist = pos.liquidationPx && pos.markPx > 0 ? (Math.abs(pos.markPx - pos.liquidationPx) / pos.markPx) * 100 : null;
                  const stats: [string, string][] = [
                    ["Size", fmtUsd(pos.sizeUsd)], ["Leverage", `${pos.leverage}x`], ["Margin", fmtUsd(pos.marginUsed)],
                    ["Entry", fmtPrice(pos.entryPx)], ["Mark", fmtPrice(pos.markPx)], ["Liquidation", pos.liquidationPx ? fmtPrice(pos.liquidationPx) : "—"],
                    ["uPnL", `${pos.unrealizedPnl >= 0 ? "+" : "−"}${fmtUsd(Math.abs(pos.unrealizedPnl))}`],
                    ["ROE", roe !== null ? fmtPct(roe) : "—"],
                    ["Funding", pos.fundingPct !== null ? fmtPct(pos.fundingPct, 4) : "—"],
                    ["Liq Distance", liqDist !== null ? `${liqDist.toFixed(2)}%` : "—"],
                    ["Danger (this position)", `${ps.score}/100`],
                    ["Side", pos.side],
                  ];
                  return (
                    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`${bare} position detail`} onClick={() => setSelectedCoin(null)}>
                      <div className="max-h-[92vh] w-full max-w-2xl min-w-0 overflow-y-auto rounded-t-2xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-4 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex min-w-0 items-center gap-2">
                          <CoinIcon coin={pos.coin} size={26} />
                          <h3 className="truncate font-display text-lg font-bold text-zinc-50">{bare} position</h3>
                          <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${pos.side === "LONG" ? "bg-emerald-400/10 text-emerald-300" : "bg-red-400/10 text-red-300"}`}>{pos.side} {pos.leverage}x</span>
                          <span className="hidden truncate font-mono text-[10px] text-zinc-600 sm:inline">{address.slice(0, 6)}…{address.slice(-4)}</span>
                          <button type="button" aria-label="Close position detail" onClick={() => setSelectedCoin(null)} className="ml-auto shrink-0 rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-400 hover:text-zinc-100"><X className="h-4 w-4" aria-hidden="true" /></button>
                        </div>
                        <div className="mt-3"><PositionChart pos={pos} height={180} /></div>
                        <dl className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums sm:grid-cols-4">
                          {stats.map(([k, v]) => (
                            <div key={k} className="min-w-0 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] p-2">
                              <dt className="text-[9px] font-bold uppercase tracking-wider text-zinc-600">{k}</dt>
                              <dd className={`truncate font-bold ${k === "Liq Distance" && liqDist !== null && liqDist < 5 ? "text-red-400" : "text-zinc-100"}`}>{v}</dd>
                            </div>
                          ))}
                        </dl>
                        <div className="mt-3 space-y-1">
                          {ps.factors.map((f) => (
                            <p key={f.label} className="flex justify-between gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
                              <span className="min-w-0 truncate">{f.label} · {f.detail}</span>
                              <span className="shrink-0 font-bold text-zinc-200">{Math.round((f.points * f.weight) / 100)} pts</span>
                            </p>
                          ))}
                          {ps.warnings.map((w) => <p key={w} className="font-mono text-[11px] font-bold text-red-400">{w}</p>)}
                        </div>
                        <div className="mt-4 flex gap-2">
                          <Link href={`/asset/${encodeURIComponent(pos.coin)}`} className="flex-1 rounded-xl bg-emerald-500 px-3 py-2.5 text-center text-[13px] font-bold text-white hover:bg-emerald-400">Open {bare} asset page</Link>
                          <button type="button" onClick={() => setSelectedCoin(null)} className="rounded-xl border border-[var(--of-border)] px-4 py-2.5 text-[13px] font-bold text-zinc-200">Close</button>
                        </div>
                        <p className="mt-2 text-center font-mono text-[10px] text-zinc-600">Watching this wallet · live refresh 15s · read-only</p>
                      </div>
                    </div>
                  );
                })()}
          </>
        )}
      </main>
    </div>
  );
}
