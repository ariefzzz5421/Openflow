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
  BookOpen,
  ChartArea,
  ChartCandlestick,
  ChartColumn,
  ChartLine,
  ChevronDown,
  Expand,
} from "lucide-react";
import {
  CANDLE_INTERVALS,
  fetchCandles,
  fetchL2Book,
  fmtPct,
  fmtPrice,
  fmtUsd,
  fmtUsdFull,
  type AssetRow,
  type CandleInterval,
  type HlCandle,
  type HlL2Book,
} from "@/lib/hyperliquid";
import CoinIcon, { HypeMark } from "@/components/CoinIcon";
import RiskCalculator from "@/components/RiskCalculator";

const CHART_THEME = {
  layout: {
    background: { color: "transparent" },
    textColor: "#a1a1aa",
    fontFamily: "var(--font-jetbrains-mono), monospace",
    fontSize: 10,
  },
  grid: {
    vertLines: { color: "rgba(255,255,255,0.04)" },
    horzLines: { color: "rgba(255,255,255,0.04)" },
  },
  timeScale: { borderColor: "#27272a", timeVisible: true },
  rightPriceScale: { borderColor: "#27272a" },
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

export default function ChartDrawer({ row, oiData, rows, onSelectCoin }: ChartDrawerProps) {
  const coin = row?.coin ?? "BTC";
  const displayName = row?.displayName ?? coin;
  const [interval, setInterval] = useState<CandleInterval>("15m");
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [book, setBook] = useState<HlL2Book | null>(null);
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
      ...CHART_THEME,
      height: 264,
      autoSize: true,
    });
    const oiChart = createChart(oiContainerRef.current, {
      ...CHART_THEME,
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

    return () => {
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
        const candles = await fetchCandles(coin, interval);
        if (cancelled || !priceSeriesRef.current) return;
        candlesRef.current = candles;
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
        const viewKey = `${coin}|${interval}`;
        if (viewKeyRef.current !== viewKey) {
          viewKeyRef.current = viewKey;
          priceChartRef.current?.timeScale().scrollToRealTime();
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
  }, [coin, interval]);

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

  const { asks, bids, spreadPct, bidUsdTotal, askUsdTotal } = useMemo(() => {
    if (!book) {
      return {
        asks: [],
        bids: [],
        spreadPct: null as number | null,
        bidUsdTotal: 0,
        askUsdTotal: 0,
      };
    }
    const [bidLevels, askLevels] = book.levels;
    const topBids = bidLevels.slice(0, 10);
    const topAsks = askLevels.slice(0, 10);
    let spread: number | null = null;
    if (topBids.length > 0 && topAsks.length > 0) {
      const bestBid = parseFloat(topBids[0].px);
      const bestAsk = parseFloat(topAsks[0].px);
      const mid = (bestBid + bestAsk) / 2;
      if (mid > 0) spread = ((bestAsk - bestBid) / mid) * 100;
    }
    const sumUsd = (levels: { px: string; sz: string }[]) =>
      levels.reduce((acc, l) => acc + parseFloat(l.px) * parseFloat(l.sz), 0);
    return {
      asks: topAsks,
      bids: topBids,
      spreadPct: spread,
      bidUsdTotal: sumUsd(bidLevels),
      askUsdTotal: sumUsd(askLevels),
    };
  }, [book]);

  const depthTotal = bidUsdTotal + askUsdTotal;
  const bidShare = depthTotal > 0 ? (bidUsdTotal / depthTotal) * 100 : 50;
  const askShare = 100 - bidShare;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Drawer header */}
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-zinc-50">
            <CoinIcon coin={coin} size={28} />
            <span className="truncate">
              {displayName}
              <span className="ml-2 inline-flex translate-y-[-2px] items-center gap-1 rounded-full border border-[#27272a] bg-[#09090b] px-2 py-0.5 align-middle font-mono text-[9px] font-semibold tracking-wider text-zinc-400">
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
        <label className="relative shrink-0">
          <span className="sr-only">Chart timeframe</span>
          <select
            value={interval}
            onChange={(e) => setInterval(e.target.value as CandleInterval)}
            className="appearance-none rounded-lg border border-[#27272a] bg-[#09090b] py-1.5 pl-3 pr-8 font-mono text-[12px] font-semibold tabular-nums text-zinc-100 outline-none transition-colors focus:border-emerald-400/50"
          >
            {CANDLE_INTERVALS.map((iv) => (
              <option key={iv} value={iv}>
                {iv}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
        </label>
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
                : "border-[#27272a] text-zinc-500 hover:text-zinc-200"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        ))}
        <span className="ml-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-600">
          {chartType}
        </span>
        <button
          type="button"
          onClick={() => priceChartRef.current?.timeScale().fitContent()}
          aria-label="Reset chart view"
          title="Reset view — fit all candles"
          className="ml-auto rounded-lg border border-[#27272a] p-1.5 text-zinc-500 transition-colors hover:text-zinc-200"
        >
          <Expand className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Dual-pane chart */}
      <div className="px-2 pt-2">
        <div ref={priceContainerRef} className="w-full" />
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

      {/* Mini L2 book */}
      <section aria-label="Order book" className="p-4">
        <h3 className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-300">
          <span className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-sky-400" aria-hidden="true" />
            Order Book
          </span>
          {spreadPct !== null && (
            <span className="font-mono text-[11px] font-medium normal-case tabular-nums tracking-normal text-zinc-400">
              Spread {spreadPct.toFixed(3)}%
            </span>
          )}
        </h3>
        <div className="mt-3 font-mono text-xs tabular-nums">
          <div className="flex justify-between pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
            <span className="w-20">Price</span>
            <span className="w-20 text-right">Size ({displayName})</span>
            <span className="w-24 text-right">Value (USD)</span>
          </div>
          {[...asks].reverse().map((lvl, i) => (
            <div key={`a-${i}`} className="flex justify-between py-0.5">
              <span className="w-20 text-red-400">{fmtPrice(parseFloat(lvl.px))}</span>
              <span className="w-20 text-right text-zinc-300">
                {parseFloat(lvl.sz).toLocaleString("en-US")}
              </span>
              <span className="w-24 text-right text-zinc-400">
                {fmtUsdFull(parseFloat(lvl.px) * parseFloat(lvl.sz))}
              </span>
            </div>
          ))}
          <div className="my-1.5 border-t border-dashed border-[#27272a]" />
          {bids.map((lvl, i) => (
            <div key={`b-${i}`} className="flex justify-between py-0.5">
              <span className="w-20 text-emerald-400">{fmtPrice(parseFloat(lvl.px))}</span>
              <span className="w-20 text-right text-zinc-300">
                {parseFloat(lvl.sz).toLocaleString("en-US")}
              </span>
              <span className="w-24 text-right text-zinc-400">
                {fmtUsdFull(parseFloat(lvl.px) * parseFloat(lvl.sz))}
              </span>
            </div>
          ))}
          {asks.length === 0 && bids.length === 0 && (
            <p className="py-3 text-center font-sans text-xs text-zinc-600">
              Loading book…
            </p>
          )}
        </div>

        {/* Stacked depth bar with data labels (all returned levels, USD) */}
        {depthTotal > 0 && (
          <div className="mt-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Book Depth — Bids vs Asks (USD)
            </p>
            <div
              className="mt-2 flex h-7 w-full overflow-hidden rounded-lg font-mono text-[10px] font-semibold tabular-nums"
              role="img"
              aria-label={`Bid depth ${fmtUsd(bidUsdTotal)} (${bidShare.toFixed(1)}%), ask depth ${fmtUsd(askUsdTotal)} (${askShare.toFixed(1)}%)`}
            >
              <div
                className="flex items-center justify-start bg-emerald-500/25 pl-2 text-emerald-300"
                style={{ width: `${bidShare}%` }}
              >
                {bidShare >= 22 && (
                  <span className="whitespace-nowrap">
                    {fmtUsd(bidUsdTotal)} · {bidShare.toFixed(0)}%
                  </span>
                )}
              </div>
              <div
                className="flex items-center justify-end bg-red-500/25 pr-2 text-red-300"
                style={{ width: `${askShare}%` }}
              >
                {askShare >= 22 && (
                  <span className="whitespace-nowrap">
                    {askShare.toFixed(0)}% · {fmtUsd(askUsdTotal)}
                  </span>
                )}
              </div>
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-zinc-500">
              <span>
                Bids{" "}
                {bidShare < 22
                  ? `${fmtUsd(bidUsdTotal)} · ${bidShare.toFixed(0)}%`
                  : fmtUsd(bidUsdTotal)}
              </span>
              <span>
                Asks{" "}
                {askShare < 22
                  ? `${askShare.toFixed(0)}% · ${fmtUsd(askUsdTotal)}`
                  : fmtUsd(askUsdTotal)}
              </span>
            </div>
          </div>
        )}
      </section>

      <div className="mx-4 border-t border-[#27272a]" />

      <RiskCalculator rows={rows} coin={coin} onSelectCoin={onSelectCoin} />

    </div>
  );
}
