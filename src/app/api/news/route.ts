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

/**
 * Headline-matched asset tags. Only assets that exist on OpenFlow are
 * tagged, with their full market id so chips link straight to the asset
 * page (xyz:GOLD, io:OAI for OpenAI...). Aliases are names, not ambiguous
 * bare words, to avoid false matches (NEAR, LINK...).
 */
interface AssetTag { label: string; symbol: string; coin: string; sector: Sector; aliases: string[] }

const mkTag = (
  symbol: string, aliases: string[], sector: Sector = "crypto",
  coin = symbol, label = symbol,
): AssetTag => ({ label, symbol, coin, sector, aliases });
const xyz = (symbol: string, aliases: string[], sector: Sector = "stocks", label = symbol) =>
  mkTag(symbol, aliases, sector, `xyz:${symbol}`, label);

const ASSET_TAGS: AssetTag[] = [
  mkTag("BTC", ["Bitcoin"]), mkTag("ETH", ["Ethereum"]), mkTag("SOL", ["Solana"]),
  mkTag("HYPE", ["Hyperliquid"]), mkTag("XRP", ["XRP", "Ripple"]),
  mkTag("DOGE", ["Dogecoin"]), mkTag("ADA", ["Cardano"]),
  mkTag("NEAR", ["Near Protocol", "NEAR Protocol"]), mkTag("LINK", ["Chainlink"]),
  mkTag("AVAX", ["Avalanche"]), mkTag("SUI", ["Sui"]), mkTag("TON", ["Toncoin"]),
  mkTag("PEPE", ["Pepe"]), mkTag("WIF", ["dogwifhat"]), mkTag("ARB", ["Arbitrum"]),
  mkTag("OP", ["Optimism"]), mkTag("INJ", ["Injective"]), mkTag("TIA", ["Celestia"]),
  mkTag("SEI", ["Sei"]), mkTag("APT", ["Aptos"]), mkTag("LTC", ["Litecoin"]),
  mkTag("BCH", ["Bitcoin Cash"]), mkTag("XLM", ["Stellar"]), mkTag("DOT", ["Polkadot"]),
  mkTag("UNI", ["Uniswap"]), mkTag("AAVE", ["Aave"]), mkTag("ZEC", ["Zcash"]),
  mkTag("XMR", ["Monero"]), mkTag("TRX", ["Tron"]),
  xyz("GOLD", ["gold"], "commodities"), xyz("SILVER", ["silver"], "commodities"),
  xyz("CL", ["crude oil", "WTI"], "commodities"),
  xyz("BRENTOIL", ["Brent crude", "Brent oil"], "commodities"),
  xyz("NATGAS", ["natural gas"], "commodities"),
  xyz("COPPER", ["copper"], "commodities"), xyz("PLATINUM", ["platinum"], "commodities"),
  xyz("NVDA", ["Nvidia"]), xyz("AAPL", ["Apple"]), xyz("MSFT", ["Microsoft"]),
  xyz("AMZN", ["Amazon"]), xyz("GOOGL", ["Google", "Alphabet"]),
  xyz("META", ["Meta Platforms", "Facebook"]), xyz("TSLA", ["Tesla"]),
  xyz("AMD", ["AMD"]), xyz("NFLX", ["Netflix"]), xyz("COIN", ["Coinbase"]),
  xyz("MSTR", ["MicroStrategy"]), xyz("PLTR", ["Palantir"]), xyz("INTC", ["Intel"]),
  xyz("HOOD", ["Robinhood"]), xyz("ORCL", ["Oracle"]), xyz("BABA", ["Alibaba"]),
  xyz("GME", ["GameStop"]), xyz("CRCL", ["Circle Internet", "USDC issuer Circle"]),
  xyz("MU", ["Micron"]), xyz("TSM", ["TSMC", "Taiwan Semiconductor"]),
  xyz("AVGO", ["Broadcom"]), xyz("QCOM", ["Qualcomm"]), xyz("ASML", ["ASML"]),
  xyz("IBM", ["IBM"]), xyz("DELL", ["Dell"]), xyz("SNOW", ["Snowflake"]),
  xyz("PANW", ["Palo Alto Networks"]), xyz("CRWD", ["CrowdStrike"]),
  xyz("RDDT", ["Reddit"]), xyz("MRNA", ["Moderna"]), xyz("SMCI", ["Super Micro"]),
  xyz("RBLX", ["Roblox"]), xyz("IREN", ["IREN"]), xyz("BMNR", ["BitMine"]),
  xyz("SP500", ["S&P 500"]), xyz("XYZ100", ["XYZ100"]),
  xyz("JP225", ["Nikkei"]), xyz("EUR", ["euro"]), xyz("JPY", ["yen"]),
  xyz("GBP", ["pound sterling"]),
  // Pre-IPO names listed on the site.
  mkTag("OAI", ["OpenAI"], "stocks", "io:OAI", "OPENAI"),
  mkTag("ANTH", ["Anthropic"], "stocks", "io:ANTH", "ANTHROPIC"),
  xyz("SPCX", ["SpaceX"], "stocks", "SPACEX"),
  xyz("SHEIN", ["Shein"], "stocks", "SHEIN"),
  xyz("ANT", ["Ant Group"], "stocks", "ANT"),
];

interface NewsItem {
  title: string;
  link: string;
  source: string;
  sector: Sector;
  publishedAt: string;
  summary: string;
  assets: { label: string; symbol: string; coin: string }[];
}

let cache: { at: number; items: NewsItem[] } | null = null;
let inflight: Promise<NewsItem[]> | null = null;
const CACHE_MS = 10 * 60 * 1000;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201D", ldquo: "\u201C",
  mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", copy: "\u00A9",
  reg: "\u00AE", trade: "\u2122", deg: "\u00B0", middot: "\u00B7",
  laquo: "\u00AB", raquo: "\u00BB", eacute: "\u00E9",
};

function decodeOnce(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => NAMED_ENTITIES[name] ?? m);
}

function decode(s: string): string {
  // Two passes: feeds double-encode entities (&amp;#x2019; -> &#x2019; -> ’).
  return decodeOnce(decodeOnce(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")))
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
}

function matchAssets(text: string): AssetTag[] {
  return ASSET_TAGS.filter((t) =>
    t.aliases.some((alias) => {
      const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Names match case-insensitively; all-caps tickers case-sensitively.
      const flags = alias === alias.toUpperCase() && alias.length <= 5 ? "" : "i";
      return new RegExp(`(^|[^A-Za-z0-9])${esc}([^A-Za-z0-9]|$)`, flags).test(text);
    }),
  );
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
            const assetSector = assets[0]?.sector;
            return {
              title, link, source: feed.source,
              sector: assetSector ?? feed.sector,
              publishedAt: when.toISOString(),
              summary, assets: assets.map(({ label, symbol, coin }) => ({ label, symbol, coin })),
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
    const wanted = ASSET_TAGS.find(
      (t) => t.coin.toUpperCase() === assetRaw.toUpperCase() || t.symbol === asset || t.label === asset,
    );
    filtered = filtered.filter((item) => {
      if (item.assets.some((a) => a.coin.toUpperCase() === assetRaw.toUpperCase() || a.symbol === asset)) return true;
      const text = `${item.title} ${item.summary}`;
      if (wanted?.aliases.some((a) => text.toLowerCase().includes(a.toLowerCase()))) return true;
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
        i.assets.some((a) => a.symbol.toLowerCase() === q || a.label.toLowerCase() === q),
    );
  }

  return NextResponse.json({
    sources: FEEDS.map((f) => f.source),
    asOf: cache ? new Date(cache.at).toISOString() : null,
    total: filtered.length,
    items: filtered.slice(0, limit),
  });
}
