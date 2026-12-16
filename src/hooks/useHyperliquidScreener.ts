"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  EXTRA_DEXES,
  classifySignal,
  fetchSnapshot,
  toAssetRow,
  type AssetRow,
  type HlAssetCtx,
  type HlAssetMeta,
} from "@/lib/hyperliquid";

/**
 * Polls the Hyperliquid market snapshot every 15s and maintains a
 * per-coin ring buffer of timestamped OI snapshots (persisted to
 * localStorage) so Δ OI 5m / 15m / 1h can be computed as history
 * accumulates. Deltas stay null — rendered as "—" — until a snapshot
 * old enough exists; nothing is extrapolated.
 */

const POLL_MS = 15_000;
const HISTORY_KEY = "openflow-oi-history-v1";
const HISTORY_RETENTION_MS = 2 * 60 * 60_000; // 2h of snapshots
const MAX_POINTS_PER_COIN = 600;

export interface OiPoint {
  t: number; // ms epoch
  oi: number; // oiUsd
}

type HistoryMap = Record<string, OiPoint[]>;

export type FeedStatus = "connecting" | "live" | "error";

export interface ScreenerState {
  rows: AssetRow[];
  status: FeedStatus;
  lastSync: number | null;
  totalOiUsd: number;
  totalVolumeUsd: number;
  oiSeries: (coin: string) => { time: number; value: number }[];
  isLoading: boolean;
  isFetching: boolean;
}

function loadHistory(): HistoryMap {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as HistoryMap;
    const cutoff = Date.now() - HISTORY_RETENTION_MS;
    for (const coin of Object.keys(parsed)) {
      parsed[coin] = parsed[coin].filter((p) => p.t >= cutoff);
      if (parsed[coin].length === 0) delete parsed[coin];
    }
    return parsed;
  } catch {
    return {};
  }
}

function persistHistory(history: HistoryMap) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    /* storage full/blocked — in-memory history still works */
  }
}

/** % change vs the latest snapshot at or before (now - windowMs). */
function deltaPct(
  points: OiPoint[] | undefined,
  now: number,
  windowMs: number,
  currentOi: number,
): number | null {
  if (!points || points.length === 0) return null;
  const target = now - windowMs;
  // Tolerance: the reference snapshot may lag the target by up to half
  // the window (poll cadence), but not more.
  let ref: OiPoint | null = null;
  for (const p of points) {
    if (p.t <= target) ref = p;
    else break;
  }
  if (!ref || target - ref.t > windowMs / 2 || ref.oi <= 0) return null;
  return ((currentOi - ref.oi) / ref.oi) * 100;
}

export function useHyperliquidScreener(): ScreenerState {
  const [rows, setRows] = useState<AssetRow[]>([]);
  const [status, setStatus] = useState<FeedStatus>("connecting");
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [totals, setTotals] = useState({ oi: 0, vol: 0 });
  const historyRef = useRef<HistoryMap>({});
  const inFlightRef = useRef(false);
  const [isFetching, setIsFetching] = useState(true);

  const poll = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsFetching(true);
    try {
      /* Main crypto dex + HIP-3 dexes (TradFi / commodities / pre-IPO).
         A failing dex never blocks the others. */
      const dexes = ["", ...EXTRA_DEXES];
      const settled = await Promise.allSettled(
        dexes.map((dex) => fetchSnapshot(dex)),
      );
      const snapshot: { meta: HlAssetMeta; ctx: HlAssetCtx; dex: string }[] =
        [];
      settled.forEach((result, i) => {
        if (result.status === "fulfilled") {
          for (const pair of result.value) {
            snapshot.push({ ...pair, dex: dexes[i] });
          }
        }
      });
      if (snapshot.length === 0) throw new Error("all dex snapshots failed");
      const now = Date.now();
      const history = historyRef.current;

      const nextRows = snapshot.map(({ meta, ctx, dex }) => {
        const row = toAssetRow(meta, ctx, dex);
        const points = history[row.coin] ?? (history[row.coin] = []);
        points.push({ t: now, oi: row.oiUsd });
        const cutoff = now - HISTORY_RETENTION_MS;
        while (points.length > 0 && points[0].t < cutoff) points.shift();
        if (points.length > MAX_POINTS_PER_COIN) {
          points.splice(0, points.length - MAX_POINTS_PER_COIN);
        }
        row.oiChange5m = deltaPct(points, now, 5 * 60_000, row.oiUsd);
        row.oiChange15m = deltaPct(points, now, 15 * 60_000, row.oiUsd);
        row.oiChange1h = deltaPct(points, now, 60 * 60_000, row.oiUsd);
        row.signal = classifySignal(row);
        return row;
      });

      persistHistory(history);
      setRows(nextRows);
      setTotals({
        oi: nextRows.reduce((sum, r) => sum + r.oiUsd, 0),
        vol: nextRows.reduce((sum, r) => sum + r.dayVolumeUsd, 0),
      });
      setLastSync(now);
      setStatus("live");
    } catch {
      // Keep the last good rows on screen; the next poll retries.
      setStatus((prev) => (prev === "live" ? "error" : prev));
    } finally {
      inFlightRef.current = false;
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    historyRef.current = loadHistory();
    void poll();
    const id = window.setInterval(() => void poll(), POLL_MS);
    return () => window.clearInterval(id);
  }, [poll]);

  const oiSeries = useCallback((coin: string) => {
    const points = historyRef.current[coin] ?? [];
    return points.map((p) => ({
      time: Math.floor(p.t / 1000),
      value: p.oi,
    }));
  }, []);

  return {
    rows,
    status,
    lastSync,
    totalOiUsd: totals.oi,
    totalVolumeUsd: totals.vol,
    oiSeries,
    isLoading: rows.length === 0 && status === "connecting",
    isFetching,
  };
}
