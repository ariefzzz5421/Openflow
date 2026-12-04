# Openflow

Real-time perpetual futures **Open Interest & momentum screener terminal** for
Hyperliquid, powered by the free Hyperliquid Public API (no API key).

## Features

- **Live screener** — all Hyperliquid perps polled every 15s (`metaAndAssetCtxs`):
  price, 24h %, single-sided USD open interest `OI × markPx / 2`, 24h volume,
  OI/Volume ratio, hourly funding.
- **OI delta tracker** — timestamped OI snapshots kept in a localStorage ring
  buffer (2h) to compute real-time Δ OI 5m / 15m / 1h per asset.
- **Signal engine** — IGNITION, CROWDED / SQUEEZE RISK, CAPITULATION / PIVOT,
  ILLIQUID (<$10M OI, hidden by default with a toggle).
- **Coin terminal drawer** — 15m/1h candlesticks (TradingView Lightweight
  Charts) with a tracked-OI line pane, a position & risk calculator
  (size, margin at 10x/20x/30x, maker vs taker fees), and a mini L2 order
  book with spread.

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · lightweight-charts

## Run

```bash
npm install
npm run dev
```

No environment variables or API keys are required — all data comes from
`POST https://api.hyperliquid.xyz/info` directly from the client.
