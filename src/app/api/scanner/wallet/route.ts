import { NextResponse } from "next/server";
import { scoreWallet, type PerpPosition } from "@/lib/perp-scanner";

/**
 * Hyperliquid 0x wallet scanner.
 * GET /api/scanner/wallet?address=0x…
 *
 * Reads live public data from POST https://api.hyperliquid.xyz/info:
 *  - clearinghouseState (main dex + HIP-3 xyz/io) for open positions,
 *    accountValue, totalMarginUsed, entryPx, liquidationPx, leverage
 *  - metaAndAssetCtxs per dex for markPx, prevDayPx (24h change) and
 *    current funding per coin
 * Every upstream call has an 8s AbortController timeout. A valid wallet
 * with no open positions returns a clean Safe (Score 0/100) state with
 * its balance — never an error. No keys; public read-only data.
 */

const INFO_URL = process.env.HYPERLIQUID_API_URL ?? "https://api.hyperliquid.xyz/info";
const DEXES = ["", "xyz", "io"] as const;
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const TIMEOUT_MS = 8_000;

interface HlPosition {
  position: {
    coin: string;
    szi: string;
    leverage: { type: string; value: number };
    entryPx: string;
    positionValue: string;
    unrealizedPnl: string;
    liquidationPx: string | null;
    marginUsed: string;
  };
}

interface HlClearinghouse {
  marginSummary: { accountValue: string; totalMarginUsed: string };
  assetPositions: HlPosition[];
}

interface HlAssetCtx {
  funding: string;
  markPx: string;
  prevDayPx: string;
}

async function hlInfo<T>(body: Record<string, unknown>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(INFO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.status === 429) throw new Error("rate-limited");
    if (!res.ok) throw new Error(`hyperliquid-${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address")?.trim() ?? "";
  if (!ADDRESS_RE.test(address)) {
    return NextResponse.json(
      { error: "Address must be 0x followed by 40 hex characters" },
      { status: 400 },
    );
  }

  try {
    const perDex = await Promise.all(
      DEXES.map(async (dex) => {
        const [state, metaCtxs] = await Promise.all([
          hlInfo<HlClearinghouse>(
            dex
              ? { type: "clearinghouseState", user: address, dex }
              : { type: "clearinghouseState", user: address },
          ),
          hlInfo<[{ universe: { name: string }[] }, HlAssetCtx[]]>(
            dex
              ? { type: "metaAndAssetCtxs", dex }
              : { type: "metaAndAssetCtxs" },
          ).catch(() => null),
        ]);
        const ctxByCoin = new Map<string, HlAssetCtx>();
        if (metaCtxs) {
          const [meta, ctxs] = metaCtxs;
          meta.universe.forEach((asset, i) => {
            if (ctxs[i]) ctxByCoin.set(asset.name, ctxs[i]);
          });
        }
        return { dex, state, ctxByCoin };
      }),
    );

    let accountValue = 0;
    let totalMarginUsed = 0;
    const positions: (PerpPosition & { change24hPct: number | null })[] = [];
    for (const { dex, state, ctxByCoin } of perDex) {
      accountValue += parseFloat(state.marginSummary?.accountValue ?? "0") || 0;
      totalMarginUsed +=
        parseFloat(state.marginSummary?.totalMarginUsed ?? "0") || 0;
      for (const entry of state.assetPositions ?? []) {
        const p = entry.position;
        const szi = parseFloat(p.szi);
        const sizeUsd = Math.abs(parseFloat(p.positionValue) || 0);
        if (!Number.isFinite(szi) || szi === 0 || sizeUsd === 0) continue;
        const bareCoin = p.coin.includes(":")
          ? p.coin.split(":").slice(1).join(":")
          : p.coin;
        const ctx = ctxByCoin.get(bareCoin) ?? ctxByCoin.get(p.coin);
        const markPx =
          (ctx ? parseFloat(ctx.markPx) : NaN) || sizeUsd / Math.abs(szi);
        const prevDayPx = ctx ? parseFloat(ctx.prevDayPx) : NaN;
        positions.push({
          coin: p.coin,
          dex,
          side: szi > 0 ? "LONG" : "SHORT",
          sizeBase: Math.abs(szi),
          sizeUsd,
          leverage: p.leverage?.value ?? 1,
          entryPx: parseFloat(p.entryPx) || 0,
          markPx,
          liquidationPx: p.liquidationPx ? parseFloat(p.liquidationPx) : null,
          marginUsed: parseFloat(p.marginUsed) || 0,
          unrealizedPnl: parseFloat(p.unrealizedPnl) || 0,
          fundingPct: ctx ? parseFloat(ctx.funding) * 100 : null,
          /* 24h high/low needs candles; the Danger Scanner panel
             enriches client-side. FOMO factor stays neutral here. */
          high24h: null,
          low24h: null,
          change24hPct:
            Number.isFinite(prevDayPx) && prevDayPx > 0
              ? ((markPx - prevDayPx) / prevDayPx) * 100
              : null,
        });
      }
    }
    positions.sort((a, b) => b.sizeUsd - a.sizeUsd);

    const scored = scoreWallet({
      address,
      accountValue,
      totalMarginUsed,
      positions,
      demo: false,
    });

    /* Real account/PnL history from the public portfolio endpoint. */
    let portfolio: { period: string; pnl: [number, number][]; accountValue: [number, number][] }[] = [];
    try {
      const raw = await hlInfo<[string, { accountValueHistory: [number, string][]; pnlHistory: [number, string][] }][]>({
        type: "portfolio",
        user: address,
      });
      portfolio = raw
        .filter(([period]) => ["day", "week", "month", "allTime"].includes(period))
        .map(([period, d]) => ({
          period,
          pnl: (d.pnlHistory ?? []).map(([t, v]) => [t, parseFloat(v)] as [number, number]),
          accountValue: (d.accountValueHistory ?? []).map(([t, v]) => [t, parseFloat(v)] as [number, number]),
        }));
    } catch {
      portfolio = [];
    }

    return NextResponse.json({
      address,
      portfolio,
      accountValue,
      totalMarginUsed,
      positions,
      dangerScore: scored.score,
      badge: positions.length === 0 ? "SAFE" : scored.badge,
      status:
        positions.length === 0
          ? "No Active Perp Positions · Safe (Score 0/100)"
          : null,
      warnings: scored.warnings,
      demo: false,
    });
  } catch (err) {
    const rateLimited = err instanceof Error && err.message === "rate-limited";
    const timedOut =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    return NextResponse.json(
      {
        error: rateLimited
          ? "Hyperliquid API rate limit — try again shortly"
          : timedOut
            ? "Hyperliquid API timed out (8s) — try again"
            : "Could not reach Hyperliquid API",
        rateLimited,
      },
      { status: rateLimited ? 429 : 502 },
    );
  }
}
