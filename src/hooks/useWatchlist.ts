"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Local-first watchlist (localStorage). Account sync is set up later by
 * the owner — no fake account state is invented here.
 */
const KEY = "openflow-watchlist";
const EVENT = "openflow-watchlist-change";

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [coins, setCoins] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setCoins(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const toggle = useCallback((coin: string) => {
    const next = read().includes(coin)
      ? read().filter((c) => c !== coin)
      : [...read(), coin];
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { coins, toggle, has: (coin: string) => coins.includes(coin) };
}
