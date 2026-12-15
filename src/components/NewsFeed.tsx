"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import CoinIcon from "@/components/CoinIcon";

/** Shared news list (real RSS via /api/news): source + date + link per item. */

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  sector: "crypto" | "stocks" | "commodities";
  publishedAt: string;
  summary: string;
  assets: { label: string; symbol: string; coin: string }[];
}

export function useNews(params: string) {
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/news?${params}`, { signal: ctrl.signal })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "News unavailable");
        setItems(data.items);
        setError(null);
      })
      .catch((err) => {
        if ((err as Error).name !== "AbortError")
          setError(err instanceof Error ? err.message : "News unavailable");
      });
    return () => ctrl.abort();
  }, [params]);
  return { items, error };
}

function whenLabel(iso: string): string {
  const d = new Date(iso);
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  const rel =
    mins < 60 ? `${mins}m ago` : mins < 1440 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`;
  return `${rel} · ${d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** Publisher favicons (verified via Google favicon service, as in IntegrationsBar). */
const PUBLISHER_DOMAIN: Record<string, string> = {
  Cointelegraph: "cointelegraph.com",
  Decrypt: "decrypt.co",
  MarketWatch: "marketwatch.com",
  CNBC: "cnbc.com",
  OilPrice: "oilprice.com",
};

function PublisherIcon({ source }: { source: string }) {
  const [failed, setFailed] = useState(false);
  const domain = PUBLISHER_DOMAIN[source];
  if (!domain || failed)
    return (
      <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-zinc-500/20 font-display text-[9px] font-bold text-zinc-300">
        {source.charAt(0)}
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-4 w-4 shrink-0 rounded bg-white/90 p-px"
    />
  );
}

const SECTOR_STYLE: Record<NewsItem["sector"], string> = {
  crypto: "text-emerald-300 ring-emerald-400/40 bg-emerald-400/10",
  stocks: "text-sky-300 ring-sky-400/40 bg-sky-400/10",
  commodities: "text-amber-300 ring-amber-400/40 bg-amber-400/10",
};

export default function NewsFeed({
  items,
  error,
  emptyText,
}: {
  items: NewsItem[] | null;
  error: string | null;
  emptyText: string;
}) {
  if (error)
    return (
      <p className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 font-mono text-[12px] text-red-300">
        {error}
      </p>
    );
  if (items === null)
    return <p className="py-4 font-mono text-[12px] tabular-nums text-zinc-500">Loading news…</p>;
  if (items.length === 0)
    return <p className="py-4 font-mono text-[12px] text-zinc-500">{emptyText}</p>;
  return (
    <ul className="flex min-w-0 flex-col gap-2">
      {items.map((item) => (
        <li
          key={`${item.link}-${item.title}`}
          className="min-w-0 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface-2)] p-3"
        >
          <a
            href={item.link}
            target="_blank"
            rel="noreferrer"
            className="group flex min-w-0 items-start gap-2"
          >
            <span className="min-w-0 flex-1 font-display text-[14px] font-bold leading-snug text-zinc-50 group-hover:underline">
              {item.title}
            </span>
            <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
          </a>
          {item.summary && (
            <p className="mt-1 line-clamp-2 text-[12px] leading-snug text-zinc-400">{item.summary}</p>
          )}
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums text-zinc-500">
            <PublisherIcon source={item.source} />
            <span className="font-bold text-zinc-300">{item.source}</span>
            <span>· {whenLabel(item.publishedAt)}</span>
            <span className={`rounded-full px-1.5 py-px font-bold uppercase tracking-wider ring-1 ${SECTOR_STYLE[item.sector]}`}>
              {item.sector}
            </span>
            {item.assets.slice(0, 4).map((a) => (
              <Link
                key={a.coin}
                href={`/asset/${encodeURIComponent(a.coin)}`}
                title={`Open ${a.label}`}
                className="flex items-center gap-1 rounded-full border border-[var(--of-border)] py-px pl-0.5 pr-1.5 font-bold text-zinc-300 transition-colors hover:border-emerald-400/40 hover:text-emerald-300"
              >
                <CoinIcon coin={a.coin} size={13} />
                {a.label}
              </Link>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
