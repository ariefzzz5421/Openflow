import { NextRequest, NextResponse } from "next/server";

/**
 * Hyperliquid perps leaderboard proxy.
 * Source (verified public, no key): GET
 * https://stats-data.hyperliquid.xyz/Mainnet/leaderboard
 * ~48k rows / ~39MB, so it is fetched server-side, cached in memory
 * for 10 minutes, ranked here, and only the requested slice is sent
 * to the browser. Ranks are computed from the source rows sorted by
 * the selected window's PnL — never invented. "combined" sums the
 * four published windows (they overlap; labelled as such in the UI).
 */

const SOURCE_URL = process.env.HYPERLIQUID_LEADERBOARD_URL ?? "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard";
const CACHE_MS = 10 * 60 * 1000;
const WINDOWS = ["day", "week", "month", "allTime"] as const;
type WindowKey = (typeof WINDOWS)[number];

interface RawRow {
  ethAddress: string;
  accountValue: string;
  windowPerformances: [string, { pnl: string; roi: string; vlm: string }][];
  displayName: string | null;
}

interface Trader {
  address: string;
  displayName: string | null;
  accountValue: number;
  windows: Record<WindowKey, { pnl: number; roi: number; vlm: number }>;
}

let cache: { at: number; traders: Trader[] } | null = null;
let inflight: Promise<Trader[]> | null = null;

async function loadTraders(): Promise<Trader[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.traders;
  if (inflight) return inflight;
  inflight = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const res = await fetch(SOURCE_URL, {
        signal: ctrl.signal,
        headers: { accept: "application/json" },
      });
      if (!res.ok) throw new Error(`leaderboard source ${res.status}`);
      const data = (await res.json()) as { leaderboardRows?: RawRow[] };
      const rows = Array.isArray(data.leaderboardRows) ? data.leaderboardRows : [];
      const traders: Trader[] = [];
      for (const r of rows) {
        if (!/^0x[a-fA-F0-9]{40}$/.test(r.ethAddress ?? "")) continue;
        const windows = {} as Trader["windows"];
        let ok = true;
        for (const w of WINDOWS) {
          const perf = r.windowPerformances?.find(([k]) => k === w)?.[1];
          const pnl = parseFloat(perf?.pnl ?? "");
          const roi = parseFloat(perf?.roi ?? "");
          const vlm = parseFloat(perf?.vlm ?? "");
          if (!Number.isFinite(pnl)) { ok = false; break; }
          windows[w] = {
            pnl,
            roi: Number.isFinite(roi) ? roi : 0,
            vlm: Number.isFinite(vlm) ? vlm : 0,
          };
        }
        if (!ok) continue;
        const accountValue = parseFloat(r.accountValue);
        traders.push({
          address: r.ethAddress.toLowerCase(),
          displayName: r.displayName || null,
          accountValue: Number.isFinite(accountValue) ? accountValue : 0,
          windows,
        });
      }
      cache = { at: Date.now(), traders };
      return traders;
    } catch (err) {
      if (cache) return cache.traders; // serve stale rather than fail
      throw err;
    } finally {
      clearTimeout(timer);
      inflight = null;
    }
  })();
  return inflight;
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const windowParam = params.get("window") ?? "allTime";
  const window: WindowKey | "combined" = (WINDOWS as readonly string[]).includes(windowParam)
    ? (windowParam as WindowKey)
    : "combined";
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const limit = Math.min(200, Math.max(1, parseInt(params.get("limit") ?? "100", 10) || 100));

  let traders: Trader[];
  try {
    traders = await loadTraders();
  } catch {
    return NextResponse.json(
      { error: "Hyperliquid leaderboard source unavailable right now." },
      { status: 502 },
    );
  }

  const metric = (t: Trader) =>
    window === "combined"
      ? WINDOWS.reduce(
          (acc, w) => ({
            pnl: acc.pnl + t.windows[w].pnl,
            vlm: acc.vlm + t.windows[w].vlm,
          }),
          { pnl: 0, vlm: 0 },
        )
      : { pnl: t.windows[window].pnl, vlm: t.windows[window].vlm };

  const ranked = [...traders]
    .sort((a, b) => metric(b).pnl - metric(a).pnl)
    .map((t, i) => ({ t, rank: i + 1, ...metric(t) }));

  const filtered = q
    ? ranked.filter(
        ({ t }) =>
          t.address.includes(q) || (t.displayName ?? "").toLowerCase().includes(q),
      )
    : ranked;

  return NextResponse.json({
    source: "stats-data.hyperliquid.xyz/Mainnet/leaderboard",
    asOf: cache ? new Date(cache.at).toISOString() : null,
    window,
    totalTraders: traders.length,
    rows: filtered.slice(0, limit).map(({ t, rank, pnl, vlm }) => ({
      rank,
      address: t.address,
      displayName: t.displayName,
      accountValue: t.accountValue,
      pnl,
      roi: window === "combined" ? t.windows.allTime.roi : t.windows[window].roi,
      vlm,
      windows: t.windows,
    })),
  });
}
