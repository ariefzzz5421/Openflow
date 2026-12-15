import { NextResponse } from "next/server";

/**
 * Profile search.
 *
 * Verified 2026-12-16: fomo.family / FOMO Labs publish NO official
 * public API, developer portal, API keys or SDK. The only documented
 * developer interface is the independent, unofficial FOMO API
 * (fomoapi.io), which requires a Bearer key. If the owner installs
 * FOMO_API_KEY in the server env, handle lookups go there and are
 * labeled unofficial. Without a key, wallet (0x…) lookups run on real
 * Hyperliquid clearinghouseState data, and handle lookups return an
 * honest explanation instead of scraping a private API.
 */

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const HANDLE_RE = /^@?[A-Za-z0-9_.-]{2,32}$/;

async function hyperliquidProfile(address: string) {
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "clearinghouseState", user: address }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 429) throw new Error("rate-limited");
  if (!res.ok) throw new Error(`hyperliquid-${res.status}`);
  const state = (await res.json()) as {
    marginSummary?: { accountValue?: string; totalMarginUsed?: string };
    assetPositions?: {
      position: {
        coin: string;
        szi: string;
        positionValue: string;
        unrealizedPnl: string;
        leverage?: { value?: number };
      };
    }[];
  };
  const positions = (state.assetPositions ?? [])
    .map((e) => e.position)
    .filter((p) => parseFloat(p.szi) !== 0)
    .map((p) => ({
      coin: p.coin,
      side: parseFloat(p.szi) > 0 ? "LONG" : "SHORT",
      sizeUsd: Math.abs(parseFloat(p.positionValue) || 0),
      leverage: p.leverage?.value ?? null,
      unrealizedPnl: parseFloat(p.unrealizedPnl) || 0,
    }))
    .sort((a, b) => b.sizeUsd - a.sizeUsd)
    .slice(0, 5);
  return {
    source: "Hyperliquid (public clearinghouseState)",
    address,
    accountValue: parseFloat(state.marginSummary?.accountValue ?? "0") || 0,
    totalMarginUsed:
      parseFloat(state.marginSummary?.totalMarginUsed ?? "0") || 0,
    positions,
  };
}

export async function POST(req: Request) {
  let body: { q?: unknown };
  try {
    body = (await req.json()) as { q?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const q = typeof body.q === "string" ? body.q.trim() : "";
  if (!q) {
    return NextResponse.json({ error: "Enter a handle or 0x wallet" }, { status: 400 });
  }

  if (ADDRESS_RE.test(q)) {
    try {
      return NextResponse.json(await hyperliquidProfile(q));
    } catch (err) {
      const rateLimited = err instanceof Error && err.message === "rate-limited";
      return NextResponse.json(
        {
          error: rateLimited
            ? "Hyperliquid API rate limit — try again shortly"
            : "Could not reach Hyperliquid API",
        },
        { status: rateLimited ? 429 : 502 },
      );
    }
  }

  if (!HANDLE_RE.test(q)) {
    return NextResponse.json(
      { error: "Enter a FOMO handle or a 0x wallet address" },
      { status: 400 },
    );
  }

  const key = process.env.FOMO_API_KEY;
  if (!key) {
    return NextResponse.json(
      {
        error:
          "FOMO has no official public API. Handle search needs the unofficial FOMO API key (FOMO_API_KEY server env) — or search a 0x wallet for live Hyperliquid profile data.",
        fomoOfficialApi: false,
      },
      { status: 422 },
    );
  }

  try {
    const handle = q.replace(/^@/, "");
    const res = await fetch(
      `https://api.fomoapi.io/v2/users/${encodeURIComponent(handle)}`,
      {
        headers: { Authorization: `Bearer ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (res.status === 404) {
      return NextResponse.json({ error: `Handle @${handle} not found` }, { status: 404 });
    }
    if (!res.ok) {
      return NextResponse.json(
        { error: `FOMO API (unofficial) returned ${res.status}` },
        { status: 502 },
      );
    }
    const data = (await res.json()) as Record<string, unknown>;
    return NextResponse.json({
      source: "FOMO API (unofficial, fomoapi.io)",
      handle,
      profile: data,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not reach FOMO API (unofficial)" },
      { status: 502 },
    );
  }
}
