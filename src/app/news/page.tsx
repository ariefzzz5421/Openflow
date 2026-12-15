"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Newspaper, Search } from "lucide-react";
import NewsFeed, { useNews } from "@/components/NewsFeed";
import ThemeToggle from "@/components/ThemeToggle";

/** /news — headlines matched to OpenFlow assets from public RSS feeds. */

const SECTORS = [
  { key: "", label: "All" },
  { key: "crypto", label: "Crypto" },
  { key: "stocks", label: "Stocks" },
  { key: "commodities", label: "Commodities" },
] as const;

export default function NewsPage() {
  const [sector, setSector] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const { items, error } = useNews(
    `limit=60${sector ? `&sector=${sector}` : ""}${debouncedQ ? `&q=${encodeURIComponent(debouncedQ)}` : ""}`,
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--of-bg)] text-zinc-100">
      <header className="border-b border-[var(--of-border)] bg-[var(--of-header)]">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-3 py-2.5">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 text-[12px] font-bold text-zinc-200 transition-colors hover:text-zinc-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Screener
          </Link>
          <span className="font-display text-[15px] font-bold tracking-tight text-zinc-50">OPENFLOW</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            <Newspaper className="h-3.5 w-3.5 text-sky-400" strokeWidth={1.75} aria-hidden="true" />
            News
          </span>
          <span className="ml-auto"><ThemeToggle /></span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl min-w-0 flex-1 px-3 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex shrink-0 rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] p-0.5" role="group" aria-label="News sector">
            {SECTORS.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={sector === s.key}
                onClick={() => setSector(s.key)}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  sector === s.key
                    ? "bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/40"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-[var(--of-border)] bg-[var(--of-surface)] px-2.5 py-1.5 sm:max-w-xs">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                const v = e.target.value;
                window.setTimeout(() => setDebouncedQ(v.trim()), 350);
              }}
              placeholder="Search headline or asset (BTC, NVDA…)"
              aria-label="Search news"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600"
            />
          </label>
        </div>
        <p className="mt-2 font-mono text-[10px] leading-snug text-zinc-600">
          Sources: Cointelegraph · Decrypt · MarketWatch · CNBC · OilPrice (public RSS, cached 10 min).
          Asset chips are headline matches — tap one to open that asset.
        </p>
        <div className="mt-3">
          <NewsFeed items={items} error={error} emptyText="No headlines match this filter right now." />
        </div>
      </main>
    </div>
  );
}
