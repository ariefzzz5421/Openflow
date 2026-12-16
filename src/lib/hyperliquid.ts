/**
 * Hyperliquid Public API client (POST https://api.hyperliquid.xyz/info,
 * no API key). Typed snapshot parsing, USD open-interest conversion,
 * derived momentum metrics, and the signal classification engine.
 */

const INFO_URL = process.env.NEXT_PUBLIC_HYPERLIQUID_API_URL ?? "https://api.hyperliquid.xyz/info";

/* ------------------------------------------------------------------ */
/* Raw API shapes                                                      */
/* ------------------------------------------------------------------ */

export interface HlAssetMeta {
  name: string;
  szDecimals: number;
  maxLeverage: number;
  /** Delisted markets stay in the API universe but are not tradeable. */
  isDelisted?: boolean;
}

export interface HlAssetCtx {
  funding: string;
  openInterest: string;
  prevDayPx: string;
  dayNtlVlm: string;
  dayBaseVlm: string;
  markPx: string;
  midPx: string | null;
  oraclePx: string;
  premium: string | null;
  impactPxs: [string, string] | null;
}

export interface HlCandle {
  t: number;
  T: number;
  s: string;
  i: string;
  o: string;
  c: string;
  h: string;
  l: string;
  v: string;
  n: number;
}

export interface HlBookLevel {
  px: string;
  sz: string;
  n: number;
}

export interface HlL2Book {
  coin: string;
  time: number;
  levels: [HlBookLevel[], HlBookLevel[]];
}

/* ------------------------------------------------------------------ */
/* Derived screener row                                                */
/* ------------------------------------------------------------------ */

export type Signal = "IGNITION" | "CROWDED" | "CAPITULATION" | "ILLIQUID" | null;

export type AssetClass =
  | "Crypto"
  | "Stocks"
  | "Commodity"
  | "Index"
  | "FX"
  | "Pre-IPO";

export interface AssetRow {
  /** Full API market id — "BTC" on the main dex, "xyz:GOLD" on HIP-3 dexes. */
  coin: string;
  /** Ticker shown in the UI — the part after the dex prefix. */
  displayName: string;
  /** Builder dex the market lives on: "" (main), "xyz", "io", … */
  dex: string;
  assetClass: AssetClass;
  maxLeverage: number;
  szDecimals: number;
  markPx: number;
  prevDayPx: number;
  /** Single-sided USD open interest: (OI base units * markPx) / 2. */
  oiUsd: number;
  oiBase: number;
  dayVolumeUsd: number;
  priceChange24h: number;
  /** oiUsd / dayVolumeUsd, in percent. */
  oiVolRatio: number;
  /** Hourly funding rate, in percent. */
  fundingPct: number;
  /** OI % change vs the tracked snapshot ~5m / 15m / 1h ago (null until history exists). */
  oiChange5m: number | null;
  oiChange15m: number | null;
  oiChange1h: number | null;
  signal: Signal;
}

export const ILLIQUID_OI_THRESHOLD = 10_000_000;

/**
 * Signal classification. Priority: ILLIQUID > CROWDED > IGNITION >
 * CAPITULATION — squeeze risk outranks ignition when both match
 * (oiChange1h >= 12% also satisfies the ignition leg).
 */
export function classifySignal(row: {
  oiUsd: number;
  oiChange1h: number | null;
  priceChange24h: number;
  fundingPct: number;
}): Signal {
  if (row.oiUsd < ILLIQUID_OI_THRESHOLD) return "ILLIQUID";
  const oi1h = row.oiChange1h;
  if ((oi1h !== null && oi1h >= 12) || Math.abs(row.fundingPct) >= 0.05) {
    return "CROWDED";
  }
  if (
    oi1h !== null &&
    oi1h >= 5 &&
    row.priceChange24h > 0 &&
    Math.abs(row.fundingPct) < 0.03
  ) {
    return "IGNITION";
  }
  if (row.priceChange24h <= -8 && oi1h !== null && oi1h <= -5) {
    return "CAPITULATION";
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* API calls                                                           */
/* ------------------------------------------------------------------ */

async function postInfo<T>(body: unknown, timeoutMs = 10_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(INFO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Hyperliquid info ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * HIP-3 builder dexes included alongside the main crypto dex.
 * xyz (trade.xyz) carries the TradFi book — stocks, indices, FX and
 * commodities ($2.0B OI, checked 2026-12-05); io carries pre-IPO names
 * (Anthropic, OpenAI). The other live dexes are near-empty (para totals
 * $5.8M across 34 markets; flx/vntl/hyna/km/cash are fully delisted).
 */
export const EXTRA_DEXES = ["xyz", "io"] as const;

const COMMODITIES = new Set([
  "GOLD",
  "SILVER",
  "PLATINUM",
  "PALLADIUM",
  "COPPER",
  "BRENTOIL",
  "CL",
  "NATGAS",
]);
const INDICES = new Set(["SP500", "XYZ100", "JP225", "KR200", "NIFTY"]);
const FX = new Set(["EUR", "GBP", "JPY"]);
const PRE_IPO = new Set(["ANT", "SPCX", "SHEIN", "ANTH", "OAI"]);

/** Asset class for a market, from its dex and base ticker. */
export function classifyAssetClass(dex: string, baseName: string): AssetClass {
  if (!dex) return "Crypto";
  if (COMMODITIES.has(baseName)) return "Commodity";
  if (INDICES.has(baseName)) return "Index";
  if (FX.has(baseName)) return "FX";
  if (PRE_IPO.has(baseName)) return "Pre-IPO";
  return "Stocks";
}

/** Full perpetuals market snapshot for one dex ("" = main crypto dex). */
export async function fetchSnapshot(
  dex = "",
): Promise<{ meta: HlAssetMeta; ctx: HlAssetCtx }[]> {
  const [meta, ctxs] = await postInfo<[{ universe: HlAssetMeta[] }, HlAssetCtx[]]>(
    dex
      ? { type: "metaAndAssetCtxs", dex }
      : { type: "metaAndAssetCtxs" },
  );
  return meta.universe
    .map((m, i) => ({ meta: m, ctx: ctxs[i] }))
    .filter((pair) => !pair.meta.isDelisted);
}

/** Parse one snapshot entry into a screener row (deltas filled in later). */
export function toAssetRow(
  meta: HlAssetMeta,
  ctx: HlAssetCtx,
  dex = "",
): AssetRow {
  const markPx = parseFloat(ctx.markPx);
  const prevDayPx = parseFloat(ctx.prevDayPx);
  const oiBase = parseFloat(ctx.openInterest);
  const oiUsd = (oiBase * markPx) / 2;
  const dayVolumeUsd = parseFloat(ctx.dayNtlVlm);
  const displayName = meta.name.includes(":")
    ? meta.name.split(":").slice(1).join(":")
    : meta.name;
  const row: AssetRow = {
    coin: meta.name,
    displayName,
    dex,
    assetClass: classifyAssetClass(dex, displayName),
    maxLeverage: meta.maxLeverage,
    szDecimals: meta.szDecimals,
    markPx,
    prevDayPx,
    oiUsd,
    oiBase,
    dayVolumeUsd,
    priceChange24h: prevDayPx > 0 ? ((markPx - prevDayPx) / prevDayPx) * 100 : 0,
    oiVolRatio: dayVolumeUsd > 0 ? (oiUsd / dayVolumeUsd) * 100 : 0,
    fundingPct: parseFloat(ctx.funding) * 100,
    oiChange5m: null,
    oiChange15m: null,
    oiChange1h: null,
    signal: null,
  };
  row.signal = classifySignal(row);
  return row;
}

export type CandleInterval =
  | "1m"
  | "3m"
  | "5m"
  | "15m"
  | "30m"
  | "1h"
  | "2h"
  | "4h"
  | "8h"
  | "12h"
  | "1d"
  | "1w"
  | "1M";

/** All candle intervals Hyperliquid serves, for the timeframe dropdown. */
export const CANDLE_INTERVALS: CandleInterval[] = [
  "1m",
  "3m",
  "5m",
  "15m",
  "30m",
  "1h",
  "2h",
  "4h",
  "8h",
  "12h",
  "1d",
  "1w",
  "1M",
];

const INTERVAL_MS: Record<CandleInterval, number> = {
  "1m": 60_000,
  "3m": 3 * 60_000,
  "5m": 5 * 60_000,
  "15m": 15 * 60_000,
  "30m": 30 * 60_000,
  "1h": 60 * 60_000,
  "2h": 2 * 60 * 60_000,
  "4h": 4 * 60 * 60_000,
  "8h": 8 * 60 * 60_000,
  "12h": 12 * 60 * 60_000,
  "1d": 24 * 60 * 60_000,
  "1w": 7 * 24 * 60 * 60_000,
  "1M": 30 * 24 * 60 * 60_000,
};

/** Recent candles for charting (default: last 200 bars). */
export async function fetchCandles(
  coin: string,
  interval: CandleInterval,
  bars = 200,
): Promise<HlCandle[]> {
  const endTime = Date.now();
  const startTime = endTime - INTERVAL_MS[interval] * bars;
  return postInfo<HlCandle[]>({
    type: "candleSnapshot",
    req: { coin, interval, startTime, endTime },
  });
}

/** Top-of-book depth (levels[0] = bids desc, levels[1] = asks asc). */
export async function fetchL2Book(coin: string): Promise<HlL2Book> {
  return postInfo<HlL2Book>({ type: "l2Book", coin });
}

/* ------------------------------------------------------------------ */
/* Formatting (tabular mono display)                                   */
/* ------------------------------------------------------------------ */

export function fmtUsd(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(digits)}`;
}

export function fmtUsdFull(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function fmtPrice(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 3 : abs >= 0.01 ? 5 : 7;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtPct(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}
