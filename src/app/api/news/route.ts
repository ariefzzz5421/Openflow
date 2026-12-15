import { NextRequest, NextResponse } from "next/server";

/**
 * Asset news from real public RSS feeds (verified reachable):
 * Cointelegraph + Decrypt (crypto), MarketWatch + CNBC (stocks/markets),
 * OilPrice (commodities/energy). Fetched server-side, cached 10 minutes,
 * deduped, sorted by published date. Headlines are matched to assets by
 * name aliases / cashtag / case-sensitive ticker to avoid false matches
 * on common words (NEAR, LINK, GOLD...). Nothing is fabricated: every
 * item carries its source, published date and original link.
 */

const FEEDS: { source: string; url: string; sector: Sector }[] = [
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss", sector: "crypto" },
  { source: "Decrypt", url: "https://decrypt.co/feed", sector: "crypto" },
  { source: "MarketWatch", url: "https://feeds.marketwatch.com/marketwatch/topstories/", sector: "stocks" },
  { source: "CNBC", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html", sector: "stocks" },
  { source: "OilPrice", url: "https://oilprice.com/rss/main", sector: "commodities" },
];

type Sector = "crypto" | "stocks" | "commodities";

/** Asset symbol -> headline aliases (names, not ambiguous bare words). */
const ALIASES: Record<string, string[]> = {
  BTC: ["Bitcoin"], ETH: ["Ethereum"], SOL: ["Solana"], HYPE: ["Hyperliquid"],
  XRP: ["XRP", "Ripple"], DOGE: ["Dogecoin"], ADA: ["Cardano"],
  NEAR: ["Near Protocol", "NEAR Protocol"], LINK: ["Chainlink"],
  AVAX: ["Avalanche"], SUI: ["Sui"], TON: ["Toncoin"], PEPE: ["Pepe"],
  WIF: ["dogwifhat"], ARB: ["Arbitrum"], OP: ["Optimism"], INJ: ["Injective"],
  TIA: ["Celestia"], SEI: ["Sei"], APT: ["Aptos"], LTC: ["Litecoin"],
  BCH: ["Bitcoin Cash"], XLM: ["Stellar"], DOT: ["Polkadot"], UNI: ["Uniswap"],
  AAVE: ["Aave"], ZEC: ["Zcash"], XMR: ["Monero"], TRX: ["Tron"],
  GOLD: ["gold"], SILVER: ["silver"], CL: ["crude oil", "WTI"],
  BRENTOIL: ["Brent crude", "Brent oil"], NATGAS: ["natural gas"],
  COPPER: ["copper"], PLATINUM: ["platinum"],
  NVDA: ["Nvidia"], AAPL: ["Apple"], MSFT: ["Microsoft"], AMZN: ["Amazon"],
  GOOGL: ["Google", "Alphabet"], GOOG: ["Google", "Alphabet"], META: ["Meta"],
  TSLA: ["Tesla"], AMD: ["AMD"], NFLX: ["Netflix"], COIN: ["Coinbase"],
  MSTR: ["MicroStrategy", "Strategy"], PLTR: ["Palantir"], INTC: ["Intel"],
  SP500: ["S&P 500"], SPX: ["S&P 500"], NDX: ["Nasdaq-100", "Nasdaq 100"],
  JP225: ["Nikkei"], EUR: ["euro"], JPY: ["yen"], GBP: ["pound sterling"],
};

const SECTOR_OF: Record<string, Sector> = {};
for (const s of ["GOLD", "SILVER", "CL", "BRENTOIL", "NATGAS", "COPPER", "PLATINUM"]) SECTOR_OF[s] = "commodities";
for (const s of ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "GOOG", "META", "TSLA", "AMD", "NFLX", "COIN", "MSTR", "PLTR", "INTC", "SP500", "SPX", "NDX", "JP225", "EUR", "JPY", "GBP"]) SECTOR_OF[s] = "stocks";

interface NewsItem {
  title: string;
  link: string;
  source: string;
  sector: Sector;
  publishedAt: string;
  summary: string;
  assets: string[];
}

let cache: { at: number; items: NewsItem[] } | null = null;
let inflight: Promise<NewsItem[]> | null = null;
const CACHE_MS = 10 * 60 * 1000;

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
}

function matchAssets(text: string): string[] {
  const found: string[] = [];
  for (const [symbol, aliases] of Object.entries(ALIASES)) {
    const hit = aliases.some((alias) => {
      const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Names match case-insensitively; all-caps tickers case-sensitively.
      const flags = alias === alias.toUpperCase() && alias.length <= 5 ? "" : "i";
      return new RegExp(`(^|[^A-Za-z0-9])${esc}([^A-Za-z0-9]|$)`, flags).test(text);
    });
    if (hit) found.push(symbol);
  }
  return found;
}

async function loadNews(): Promise<NewsItem[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.items;
  if (inflight) return inflight;
  inflight = (async () => {
    const results = await Promise.allSettled(
      FEEDS.map(async (feed) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12_000);
        try {
          const res = await fetch(feed.url, {
            signal: ctrl.signal,
            headers: { accept: "application/rss+xml, application/xml, text/xml", "user-agent": "OpenFlow news reader" },
          });
          if (!res.ok) throw new Error(`${feed.source} ${res.status}`);
          const xml = await res.text();
          const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
          return blocks.map((b): NewsItem | null => {
            const title = tag(b, "title");
            const link = tag(b, "link");
            const pub = tag(b, "pubDate") || tag(b, "dc:date");
            const when = pub ? new Date(pub) : null;
            if (!title || !/^https?:\/\//.test(link) || !when || Number.isNaN(when.getTime())) return null;
            const summary = tag(b, "description").slice(0, 240);
            const assets = matchAssets(`${title} ${summary}`);
            const assetSector = assets.map((a) => SECTOR_OF[a]).find(Boolean);
            return {
              title, link, source: feed.source,
              sector: assetSector ?? feed.sector,
              publishedAt: when.toISOString(),
              summary, assets,
            };
          }).filter((x): x is NewsItem => x !== null);
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    const seen = new Set<string>();
    const items = results
      .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
      .filter((item) => {
        const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    if (items.length === 0 && cache) return cache.items;
    cache = { at: Date.now(), items };
    return items;
  })();
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const sector = params.get("sector");
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const assetRaw = (params.get("asset") ?? "").trim();
  const asset = assetRaw.includes(":") ? assetRaw.split(":").slice(1).join(":").toUpperCase() : assetRaw.toUpperCase();
  const limit = Math.min(100, Math.max(1, parseInt(params.get("limit") ?? "50", 10) || 50));

  let items: NewsItem[];
  try {
    items = await loadNews();
  } catch {
    return NextResponse.json({ error: "News feeds unavailable right now." }, { status: 502 });
  }

  let filtered = items;
  if (asset) {
    const aliases = ALIASES[asset] ?? [];
    filtered = filtered.filter((item) => {
      if (item.assets.includes(asset)) return true;
      const text = `${item.title} ${item.summary}`;
      if (aliases.some((a) => text.toLowerCase().includes(a.toLowerCase()))) return true;
      // Cashtag or case-sensitive bare ticker for unmapped assets.
      return new RegExp(`(^|[^A-Za-z0-9])\\$?${asset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`).test(text);
    });
  }
  if (sector === "crypto" || sector === "stocks" || sector === "commodities") {
    filtered = filtered.filter((i) => i.sector === sector);
  }
  if (q) {
    filtered = filtered.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.summary.toLowerCase().includes(q) ||
        i.assets.some((a) => a.toLowerCase() === q),
    );
  }

  return NextResponse.json({
    sources: FEEDS.map((f) => f.source),
    asOf: cache ? new Date(cache.at).toISOString() : null,
    total: filtered.length,
    items: filtered.slice(0, limit),
  });
}
