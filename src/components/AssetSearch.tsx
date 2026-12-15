"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Clock, Search, TrendingUp } from "lucide-react";
import {
  fmtPct,
  fmtPrice,
  fmtUsd,
  type AssetClass,
  type AssetRow,
} from "@/lib/hyperliquid";
import CoinIcon from "@/components/CoinIcon";

/**
 * Header asset search with a live preview dropdown: typing (or focusing
 * with an empty query) shows matching markets with icon, sector badge,
 * price, 24h change and OI from the already-loaded screener rows.
 * Empty focus shows recent picks + top-OI markets. Full keyboard support
 * (↑/↓/Enter/Esc); selecting opens /asset/<coin>.
 */

const RECENT_KEY = "openflow-recent-assets";
const MAX_RESULTS = 8;

const CLASS_CHIP: Record<AssetClass, string> = {
  Crypto: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30",
  Stocks: "bg-sky-400/10 text-sky-300 ring-sky-400/30",
  Commodity: "bg-amber-400/10 text-amber-300 ring-amber-400/30",
  Index: "bg-violet-400/10 text-violet-300 ring-violet-400/30",
  FX: "bg-teal-400/10 text-teal-300 ring-teal-400/30",
  "Pre-IPO": "bg-fuchsia-400/10 text-fuchsia-300 ring-fuchsia-400/30",
};

function loadRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export default function AssetSearch({
  rows,
  query,
  onQueryChange,
  onSelect,
  inputRef,
  variant = "header",
}: {
  rows: AssetRow[];
  query: string;
  onQueryChange: (q: string) => void;
  onSelect: (coin: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  variant?: "header" | "drawer";
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => setRecent(loadRecent()), []);

  /* Close on outside click/tap. */
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const trimmed = query.trim().toLowerCase();
  const { sections, flat } = useMemo(() => {
    if (trimmed) {
      const scored = rows
        .map((r) => {
          const name = r.displayName.toLowerCase();
          const coin = r.coin.toLowerCase();
          let score = -1;
          if (name === trimmed || coin === trimmed) score = 0;
          else if (name.startsWith(trimmed)) score = 1;
          else if (name.includes(trimmed) || coin.includes(trimmed)) score = 2;
          else if (r.assetClass.toLowerCase().includes(trimmed)) score = 3;
          return { r, score };
        })
        .filter((s) => s.score >= 0)
        .sort((a, b) => a.score - b.score || b.r.oiUsd - a.r.oiUsd)
        .slice(0, MAX_RESULTS)
        .map((s) => s.r);
      return {
        sections: [{ label: null as string | null, items: scored }],
        flat: scored,
      };
    }
    const byCoin = new Map(rows.map((r) => [r.coin, r]));
    const recentRows = recent
      .map((c) => byCoin.get(c))
      .filter((r): r is AssetRow => Boolean(r));
    const recentSet = new Set(recentRows.map((r) => r.coin));
    const popular = [...rows]
      .sort((a, b) => b.oiUsd - a.oiUsd)
      .filter((r) => !recentSet.has(r.coin))
      .slice(0, MAX_RESULTS - recentRows.length);
    const secs = [
      ...(recentRows.length
        ? [{ label: "Recent", items: recentRows }]
        : []),
      { label: "Top open interest", items: popular },
    ];
    return { sections: secs, flat: secs.flatMap((s) => s.items) };
  }, [rows, trimmed, recent]);

  /* Keep the highlighted row in range and scrolled into view. */
  useEffect(() => setActive(0), [trimmed]);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (row: AssetRow) => {
    const next = [row.coin, ...recent.filter((c) => c !== row.coin)].slice(0, 5);
    setRecent(next);
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — recent list just won't persist */
    }
    setOpen(false);
    onQueryChange("");
    onSelect(row.coin);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (flat.length === 0) return;
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a + delta + flat.length) % flat.length);
    } else if (e.key === "Enter") {
      if (open && flat[active]) {
        e.preventDefault();
        choose(flat[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  let idx = -1;
  return (
    <div ref={rootRef} className={`relative min-w-0 ${variant === "drawer" ? "w-full" : "flex-1 sm:w-64 sm:flex-none"}`}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`asset-search-listbox-${variant}`}
        aria-activedescendant={
          open && flat[active] ? `asset-search-${variant}-${active}` : undefined
        }
        value={query}
        onChange={(e) => {
          onQueryChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search asset"
        aria-label="Search asset"
        autoComplete="off"
        className="w-full rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] py-2 pl-9 pr-9 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-400/50"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--of-border)] bg-[var(--of-bg)] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
        /
      </kbd>

      {open && (
        <div
          ref={listRef}
          id={`asset-search-listbox-${variant}`}
          role="listbox"
          aria-label="Asset results"
          className={`absolute left-0 right-0 top-full z-50 mt-2 max-h-[70dvh] overflow-y-auto overflow-x-hidden rounded-xl border border-[var(--of-border)] bg-[var(--of-surface)] shadow-2xl shadow-black/40 ${variant === "header" ? "sm:left-auto sm:w-[26rem] sm:max-w-[calc(100vw-2rem)]" : ""}`}
        >
          {rows.length === 0 ? (
            <p className="px-3 py-4 font-mono text-[12px] tabular-nums text-zinc-500">
              Loading markets…
            </p>
          ) : flat.length === 0 ? (
            <div className="px-3 py-4">
              <p className="font-sans text-[13px] font-semibold text-zinc-200">
                No market matches “{query.trim()}”
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                Try a ticker like BTC, GOLD or NVDA.
              </p>
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.label ?? "results"}>
                {section.label && (
                  <p className="flex items-center gap-1.5 px-3 pb-1 pt-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {section.label === "Recent" ? (
                      <Clock className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    )}
                    {section.label}
                  </p>
                )}
                {section.items.map((row) => {
                  idx += 1;
                  const i = idx;
                  const up = row.priceChange24h >= 0;
                  return (
                    <button
                      key={row.coin}
                      id={`asset-search-${variant}-${i}`}
                      data-idx={i}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(row)}
                      className={`flex w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                        i === active ? "bg-emerald-400/10" : ""
                      }`}
                    >
                      <CoinIcon coin={row.coin} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-display text-[13px] font-bold tracking-tight text-zinc-50">
                            {row.displayName}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-wider ring-1 ${CLASS_CHIP[row.assetClass]}`}
                          >
                            {row.assetClass}
                          </span>
                          {row.dex && (
                            <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                              {row.dex}
                            </span>
                          )}
                        </span>
                        <span className="block truncate font-mono text-[10px] tabular-nums text-zinc-500">
                          OI {fmtUsd(row.oiUsd)} · Vol {fmtUsd(row.dayVolumeUsd)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right font-mono tabular-nums">
                        <span className="block text-[12px] font-semibold text-zinc-100">
                          {fmtPrice(row.markPx)}
                        </span>
                        <span
                          className={`block text-[10px] ${up ? "text-emerald-400" : "text-red-400"}`}
                        >
                          {fmtPct(row.priceChange24h)} 24h
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
          <p className="border-t border-[var(--of-border)] px-3 py-1.5 font-mono text-[10px] tabular-nums text-zinc-600">
            ↑↓ navigate · Enter open · Esc close
          </p>
        </div>
      )}
    </div>
  );
}
