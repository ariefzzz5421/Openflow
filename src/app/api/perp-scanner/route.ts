import { NextResponse } from "next/server";

/**
 * Server proxy for Hyperliquid clearinghouseState so wallet scans run
 * from one place with validation, timeouts and honest error mapping.
 * Queries the main dex plus the HIP-3 dexes the screener covers
 * (xyz, io) and merges positions. No keys, public read-only data.
 */

const INFO_URL = "https://api.hyperliquid.xyz/info";
const DEXES = ["", "xyz", "io"] as const;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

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
  marginSummary: {
    accountValue: string;
    totalMarginUsed: string;
  };
  assetPositions: HlPosition[];
}

async function clearinghouseState(
  user: string,
  dex: string,
): Promise<HlClearinghouse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(INFO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        dex
          ? { type: "clearinghouseState", user, dex }
          : { type: "clearinghouseState", user },
      ),
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.status === 429) throw new Error("rate-limited");
    if (!res.ok) throw new Error(`hyperliquid-${res.status}`);
    return (await res.json()) as HlClearinghouse;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  let body: { user?: unknown };
  try {
    body = (await req.json()) as { user?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const user = typeof body.user === "string" ? body.user.trim() : "";
  if (!ADDRESS_RE.test(user)) {
    return NextResponse.json(
      { error: "Address must be 0x followed by 40 hex characters" },
      { status: 400 },
    );
  }

  try {
    const states = await Promise.all(
      DEXES.map(async (dex) => ({ dex, state: await clearinghouseState(user, dex) })),
    );
    let accountValue = 0;
    let totalMarginUsed = 0;
    const positions = [];
    for (const { dex, state } of states) {
      accountValue += parseFloat(state.marginSummary?.accountValue ?? "0") || 0;
      totalMarginUsed += parseFloat(state.marginSummary?.totalMarginUsed ?? "0") || 0;
      for (const entry of state.assetPositions ?? []) {
        const p = entry.position;
        const szi = parseFloat(p.szi);
        const sizeUsd = Math.abs(parseFloat(p.positionValue) || 0);
        if (!Number.isFinite(szi) || szi === 0 || sizeUsd === 0) continue;
        positions.push({
          coin: p.coin,
          dex,
          side: szi > 0 ? "LONG" : "SHORT",
          sizeBase: Math.abs(szi),
          sizeUsd,
          leverage: p.leverage?.value ?? 1,
          entryPx: parseFloat(p.entryPx) || 0,
          markPx: sizeUsd / Math.abs(szi),
          liquidationPx: p.liquidationPx ? parseFloat(p.liquidationPx) : null,
          marginUsed: parseFloat(p.marginUsed) || 0,
          unrealizedPnl: parseFloat(p.unrealizedPnl) || 0,
        });
      }
    }
    return NextResponse.json({
      address: user,
      accountValue,
      totalMarginUsed,
      positions,
      demo: false,
    });
  } catch (err) {
    const rateLimited = err instanceof Error && err.message === "rate-limited";
    return NextResponse.json(
      {
        error: rateLimited
          ? "Hyperliquid API rate limit — try again shortly"
          : "Could not reach Hyperliquid API",
        rateLimited,
      },
      { status: rateLimited ? 429 : 502 },
    );
  }
}
