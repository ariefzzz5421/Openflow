"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  LineSeries,
  type IChartApi,
  type IRange,
  type ISeriesApi,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  ChartArea,
  ChartCandlestick,
  ChartColumn,
  ChartLine,
  ChevronDown,
  Expand,
  Star,
} from "lucide-react";
import { useWatchlist } from "@/hooks/useWatchlist";
import {
  CANDLE_INTERVALS,
  fetchCandles,
  fetchL2Book,
  fmtPct,
  fmtPrice,
  fmtUsd,
  type AssetRow,
  type CandleInterval,
  type HlCandle,
  type HlL2Book,
} from "@/lib/hyperliquid";
import CoinIcon, { HypeMark } from "@/components/CoinIcon";
import RiskCalculator from "@/components/RiskCalculator";
import FightingOrderbook from "@/components/FightingOrderbook";
import OrderbookWarArena from "@/components/OrderbookWarArena";
import NewsFeed, { useNews } from "@/components/NewsFeed";

/* Canvas chart colours follow the site theme (data-theme on <html>). */
function chartTheme() {
  const light =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "light";
  return {
    layout: {
      background: { color: "transparent" },
      textColor: light ? "#52525b" : "#a1a1aa",
      fontFamily: "var(--font-jetbrains-mono), monospace",
      fontSize: 10,
    },
    grid: {
      vertLines: { color: light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.04)" },
      horzLines: { color: light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.04)" },
    },
    timeScale: { borderColor: light ? "#dcdce2" : "#27272a", timeVisible: true },
    rightPriceScale: { borderColor: light ? "#dcdce2" : "#27272a" },
  };
}

const CHART_BEHAVIOUR = {
  /* Full interactivity: drag / touch pan, wheel + pinch zoom. Vertical
     touch drag still scrolls the page on phones. */
  handleScroll: {
    mouseWheel: true,
    pressedMouseMove: true,
    horzTouchDrag: true,
    vertTouchDrag: false,
  },
  handleScale: {
    mouseWheel: true,
    pinch: true,
    axisPressedMouseMove: true,
  },
  kineticScroll: { touch: true, mouse: false },
} as const;

type ChartType = "candles" | "bars" | "line" | "area";

/** Dropdown value: a candle interval, or a long range preset. 5Y plots
    weekly candles for ~5 years; ALL plots monthly candles back to the
    asset's first Hyperliquid history (shorter for newer listings). */
type Timeframe = CandleInterval | "5Y" | "ALL";
const RANGE_PRESETS: Record<"5Y" | "ALL", { interval: CandleInterval; bars: number; note: string }> = {
  "5Y": { interval: "1w", bars: 262, note: "5Y · weekly candles" },
  ALL: { interval: "1M", bars: 240, note: "ALL · monthly candles since listing" },
};

const CHART_TYPES: { id: ChartType; label: string; Icon: typeof ChartCandlestick }[] = [
  { id: "candles", label: "Candlestick chart", Icon: ChartCandlestick },
  { id: "bars", label: "Bar chart", Icon: ChartColumn },
  { id: "line", label: "Line chart", Icon: ChartLine },
  { id: "area", label: "Area chart", Icon: ChartArea },
];

function toOhlc(candles: HlCandle[]) {
  return candles.map((c) => ({
    time: Math.floor(c.t / 1000) as UTCTimestamp,
    open: parseFloat(c.o),
    high: parseFloat(c.h),
    low: parseFloat(c.l),
    close: parseFloat(c.c),
  }));
}

function toCloseLine(candles: HlCandle[]) {
  return candles.map((c) => ({
    time: Math.floor(c.t / 1000) as UTCTimestamp,
    value: parseFloat(c.c),
  }));
}

interface ChartDrawerProps {
  row: AssetRow | null;
  oiData: { time: number; value: number }[];
  /** All markets, for the calculator's token picker. */
  rows: AssetRow[];
  onSelectCoin: (coin: string) => void;
}

function AssetNews({ coin, displayName }: { coin: string; displayName: string }) {
  const { items, error } = useNews(`asset=${encodeURIComponent(coin)}&limit=6`);
  return (
    <NewsFeed
      items={items}
      error={error}
      emptyText={`No recent headlines matched ${displayName} in the current feeds.`}
    />
  );
}

export default function ChartDrawer({ row, oiData, rows, onSelectCoin }: ChartDrawerProps) {
  const coin = row?.coin ?? "BTC";
  const watchlist = useWatchlist();
  const displayName = row?.displayName ?? coin;
  const [timeframe, setTimeframe] = useState<Timeframe>("15m");
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [book, setBook] = useState<HlL2Book | null>(null);
  const [historyFrom, setHistoryFrom] = useState<number | null>(null);
  const priceContainerRef = useRef<HTMLDivElement | null>(null);
  const oiContainerRef = useRef<HTMLDivElement | null>(null);
  const priceChartRef = useRef<IChartApi | null>(null);
  const oiChartRef = useRef<IChartApi | null>(null);
  const priceSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const oiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const candlesRef = useRef<HlCandle[]>([]);
  /* Point counts actually plotted per pane — the range sync checks these. */
  const chartDataRef = useRef({ price: 0, oi: 0 });
  /* Last coin|interval the view was parked on the live edge for. */
  const viewKeyRef = useRef("");
  const chartTypeRef = useRef<ChartType>("candles");

  /* Build (or rebuild) the price series for the active chart type. */
  const buildPriceSeries = (chart: IChartApi, type: ChartType) => {
    let series: ISeriesApi<SeriesType>;
    if (type === "bars") {
      series = chart.addSeries(BarSeries, {
        upColor: "#22c55e",
        downColor: "#ef4444",
      }) as ISeriesApi<SeriesType>;
    } else if (type === "line") {
      series = chart.addSeries(LineSeries, {
        color: "#fbbf24",
        lineWidth: 2,
      }) as ISeriesApi<SeriesType>;
    } else if (type === "area") {
      series = chart.addSeries(AreaSeries, {
        lineColor: "#fbbf24",
        lineWidth: 2,
        topColor: "rgba(251,191,36,0.32)",
        bottomColor: "rgba(251,191,36,0.0)",
      }) as ISeriesApi<SeriesType>;
    } else {
      series = chart.addSeries(CandlestickSeries, {
        upColor: "#22c55e",
        downColor: "#ef4444",
        borderVisible: false,
        wickUpColor: "#22c55e",
        wickDownColor: "#ef4444",
      }) as ISeriesApi<SeriesType>;
    }
    const candles = candlesRef.current;
    if (candles.length > 0) {
      if (type === "line" || type === "area") {
        (series as ISeriesApi<"Line">).setData(toCloseLine(candles));
      } else {
        (series as ISeriesApi<"Candlestick">).setData(toOhlc(candles));
      }
    }
    return series;
  };

  /* Create both charts once. */
  useEffect(() => {
    if (!priceContainerRef.current || !oiContainerRef.current) return;
    const priceChart = createChart(priceContainerRef.current, {
      ...chartTheme(),
      ...CHART_BEHAVIOUR,
      height: 264,
      autoSize: true,
    });
    const oiChart = createChart(oiContainerRef.current, {
      ...chartTheme(),
      ...CHART_BEHAVIOUR,
      height: 168,
      autoSize: true,
    });
    const oiLine = oiChart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      /* Compact axis labels ($633M) keep the pane inside phone widths. */
      priceFormat: {
        type: "custom",
        formatter: (price: number) => fmtUsd(price),
      },
    });
    priceChartRef.current = priceChart;
    oiChartRef.current = oiChart;
    oiSeriesRef.current = oiLine;
    priceSeriesRef.current = buildPriceSeries(priceChart, chartTypeRef.current);

    /* One-way sync only: the price pane is the master and the OI pane
       follows it. (Letting the OI pane drive trapped the price chart in
       the OI series' narrow clock window — its points land every 15s, so
       its default view spans only minutes.) A chart with no data yet has
       no time scale to set — setVisibleRange throws "Value is null"
       there — so skip those syncs, and never let a sync throw. */
    let syncing = false;
    const syncPriceToOi = (range: IRange<Time> | null) => {
      if (syncing || !range) return;
      if (chartDataRef.current.oi < 1) return;
      syncing = true;
      try {
        oiChart.timeScale().setVisibleRange(range);
      } catch {
        /* OI pane not ready for a range yet */
      }
      syncing = false;
    };
    priceChart.timeScale().subscribeVisibleTimeRangeChange(syncPriceToOi);

    /* Re-skin both panes when the theme toggle flips data-theme. */
    const themeObserver = new MutationObserver(() => {
      priceChart.applyOptions(chartTheme());
      oiChart.applyOptions(chartTheme());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      themeObserver.disconnect();
      priceChart.timeScale().unsubscribeVisibleTimeRangeChange(syncPriceToOi);
      priceChart.remove();
      oiChart.remove();
      priceChartRef.current = null;
      oiChartRef.current = null;
      priceSeriesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Swap the price series when the chart type changes. */
  useEffect(() => {
    chartTypeRef.current = chartType;
    const chart = priceChartRef.current;
    if (!chart) return;
    if (priceSeriesRef.current) {
      chart.removeSeries(priceSeriesRef.current);
    }
    priceSeriesRef.current = buildPriceSeries(chart, chartType);
    chart.timeScale().scrollToRealTime();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartType]);

  /* Load candles for the selected coin/interval, refresh on the poll cadence. */
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const preset =
          timeframe === "5Y" || timeframe === "ALL" ? RANGE_PRESETS[timeframe] : null;
        const candles = await fetchCandles(
          coin,
          preset ? preset.interval : (timeframe as CandleInterval),
          preset ? preset.bars : 200,
        );
        if (cancelled || !priceSeriesRef.current) return;
        candlesRef.current = candles;
        setHistoryFrom(candles.length > 0 ? candles[0].t : null);
        chartDataRef.current.price = candles.length;
        if (chartTypeRef.current === "line" || chartTypeRef.current === "area") {
          (priceSeriesRef.current as ISeriesApi<"Line">).setData(
            toCloseLine(candles),
          );
        } else {
          (priceSeriesRef.current as ISeriesApi<"Candlestick">).setData(
            toOhlc(candles),
          );
        }
        /* Jump to the live edge only when the coin/interval changes —
           routine 15s refreshes must not yank the user's pan/zoom back. */
        const viewKey = `${coin}|${timeframe}`;
        if (viewKeyRef.current !== viewKey) {
          viewKeyRef.current = viewKey;
          if (timeframe === "5Y" || timeframe === "ALL") {
            priceChartRef.current?.timeScale().fitContent();
          } else {
            priceChartRef.current?.timeScale().scrollToRealTime();
          }
        }
      } catch {
        /* keep the previous candles on screen */
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [coin, timeframe]);

  /* Plot the tracked OI series. */
  useEffect(() => {
    if (!oiSeriesRef.current) return;
    const seen = new Set<number>();
    const data = oiData
      .filter((p) => {
        if (seen.has(p.time)) return false;
        seen.add(p.time);
        return true;
      })
      .sort((a, b) => a.time - b.time)
      .map((p) => ({ time: p.time as UTCTimestamp, value: p.value }));
    chartDataRef.current.oi = data.length;
    oiSeriesRef.current.setData(data);
  }, [oiData]);

  /* Poll the L2 book every 5s for the inspected coin. */
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const next = await fetchL2Book(coin);
        /* The API occasionally answers null under load — keep the last book. */
        if (!cancelled && next && Array.isArray(next.levels)) setBook(next);
      } catch {
        /* keep the previous book */
      }
    };
    setBook(null);
    void load();
    const id = window.setInterval(() => void load(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [coin]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Drawer header: watchlist star in the top-right corner,
          timeframe selector shifted down beneath it */}
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-zinc-50">
            <CoinIcon coin={coin} size={28} />
            <span className="truncate">
              {displayName}
              <span className="ml-2 inline-flex translate-y-[-2px] items-center gap-1 rounded-full border border-[var(--of-border)] bg-[var(--of-bg)] px-2 py-0.5 align-middle font-mono text-[9px] font-semibold tracking-wider text-zinc-400">
                <HypeMark size={11} />
                {row?.dex
                  ? `${row.dex.toUpperCase()} · HIP-3 · ${row.assetClass.toUpperCase()}`
                  : "HYPERLIQUID PERP"}
              </span>
            </span>
          </h2>
          {row && (
            <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
              <span className="text-zinc-100">{fmtPrice(row.markPx)}</span>{" "}
              <span className={row.priceChange24h >= 0 ? "text-emerald-400" : "text-red-400"}>
                {fmtPct(row.priceChange24h)} 24h
              </span>
              {" · "}OI {fmtUsd(row.oiUsd)}
              {" · "}Funding {fmtPct(row.fundingPct, 4)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <button
            type="button"
            aria-label={watchlist.has(coin) ? "Remove from watchlist" : "Add to watchlist"}
            aria-pressed={watchlist.has(coin)}
            onClick={() => watchlist.toggle(coin)}
            className="rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-500 transition-colors hover:text-amber-400"
          >
            <Star className={`h-4 w-4 ${watchlist.has(coin) ? "fill-amber-400 text-amber-400" : ""}`} aria-hidden="true" />
          </button>
          <label className="relative mt-1 shrink-0">
            <span className="sr-only">Chart timeframe</span>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as Timeframe)}
              className="appearance-none rounded-lg border border-[var(--of-border)] bg-[var(--of-bg)] py-1.5 pl-3 pr-8 font-mono text-[12px] font-semibold tabular-nums text-zinc-100 outline-none transition-colors focus:border-emerald-400/50"
            >
              {CANDLE_INTERVALS.map((iv) => (
                <option key={iv} value={iv}>
                  {iv}
                </option>
              ))}
              <option value="5Y">5Y</option>
              <option value="ALL">ALL</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
          </label>
        </div>
      </div>

      {/* Chart type toolbar */}
      <div className="flex items-center gap-1 px-4 pt-3">
        {CHART_TYPES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setChartType(id)}
            aria-pressed={chartType === id}
            aria-label={label}
            title={label}
            className={`rounded-lg border p-1.5 transition-colors ${
              chartType === id
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                : "border-[var(--of-border)] text-zinc-500 hover:text-zinc-200"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        ))}
        <span className="ml-1.5 hidden font-mono text-[10px] uppercase tracking-wider text-zinc-600 min-[420px]:inline">
          {chartType}
        </span>
        <button
          type="button"
          onClick={() => priceChartRef.current?.timeScale().fitContent()}
          aria-label="Reset chart view"
          title="Reset view — fit all candles"
          className="ml-auto rounded-lg border border-[var(--of-border)] p-1.5 text-zinc-500 transition-colors hover:text-zinc-200"
        >
          <Expand className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Dual-pane chart */}
      <div className="px-2 pt-2">
        <div className="relative min-w-0">
          <div ref={priceContainerRef} className="w-full" />
        </div>
        {(timeframe === "5Y" || timeframe === "ALL") && (
          <p className="px-2 pt-1 font-mono text-[10px] tabular-nums text-zinc-500">
            {RANGE_PRESETS[timeframe].note}
            {historyFrom
              ? ` · history from ${new Date(historyFrom).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}`
              : ""}
          </p>
        )}
        <p className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          Open Interest (tracked, USD)
        </p>
        <div ref={oiContainerRef} className="w-full" />
        {oiData.length < 2 && (
          <p className="px-2 pb-1 font-mono text-[11px] tabular-nums text-zinc-600">
            OI history accumulating — deltas appear as snapshots age (5m / 15m / 1h).
          </p>
        )}
      </div>

      {/* Orderbook War Arena above the fighting value blocks */}
      <OrderbookWarArena book={book} displayName={displayName} symbol={coin} markPx={row?.markPx ?? 0} />
      <FightingOrderbook book={book} displayName={displayName} />

      {/* Per-asset news feed (real RSS headlines matched to this asset) */}
      <section aria-label={`${displayName} news`} className="min-w-0 px-4 pb-2 pt-1">
        <h3 className="pb-2 font-display text-[13px] font-bold uppercase tracking-wider text-zinc-200">
          {displayName} News
        </h3>
        <AssetNews coin={coin} displayName={displayName} />
      </section>

      <div className="mx-4 border-t border-[var(--of-border)]" />

      <RiskCalculator rows={rows} coin={coin} onSelectCoin={onSelectCoin} />

    </div>
  );
}
