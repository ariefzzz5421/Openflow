"use client";

import { useState } from "react";

/**
 * Official per-coin icon served by Hyperliquid's own app
 * (https://app.hyperliquid.xyz/coins/<COIN>.svg). Coins without an icon
 * there fall back to a deterministic colored monogram.
 */
export function coinIconUrl(coin: string): string {
  return `https://app.hyperliquid.xyz/coins/${encodeURIComponent(coin)}.svg`;
}

/**
 * Small official HYPE logo used as the Hyperliquid venue mark — overlaid on
 * coin icons in the screener so every listed market reads as a Hyperliquid
 * perp at a glance.
 */
export function HypeMark({ size = 12 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={coinIconUrl("HYPE")}
      alt="Hyperliquid"
      title="Hyperliquid perp"
      width={size}
      height={size}
      loading="lazy"
      className="rounded-full bg-[#0b0e0d] ring-2 ring-[var(--of-surface)]"
      style={{ width: size, height: size }}
    />
  );
}

function hueFromCoin(coin: string): number {
  let hash = 0;
  for (let i = 0; i < coin.length; i++) {
    hash = (hash * 31 + coin.charCodeAt(i)) % 360;
  }
  return hash;
}

export default function CoinIcon({
  coin,
  size = 22,
}: {
  coin: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    const hue = hueFromCoin(coin);
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold"
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * 0.48),
          color: `hsl(${hue} 80% 72%)`,
          backgroundColor: `hsl(${hue} 45% 20%)`,
        }}
      >
        {coin.charAt(0)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={coinIconUrl(coin)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className="shrink-0 rounded-full"
      style={{ width: size, height: size }}
    />
  );
}
