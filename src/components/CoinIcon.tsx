"use client";

import { useState } from "react";
import { Flame, Radiation } from "lucide-react";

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

/** Base ticker without the HIP-3 dex prefix ("xyz:NATGAS" -> "NATGAS"). */
export function baseTicker(coin: string): string {
  return coin.includes(":") ? coin.split(":").slice(1).join(":") : coin;
}

/**
 * Markets Hyperliquid serves no coin SVG for (audited 2026-12-16:
 * xyz:NATGAS, xyz:COPPER, xyz:URNM among others) get a proper themed
 * glyph instead of a broken-image monogram.
 */
function CustomCoinGlyph({ base, size }: { base: string; size: number }) {
  if (base === "NATGAS") {
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-full"
        style={{
          width: size,
          height: size,
          background: "radial-gradient(circle at 35% 30%, #fdba74, #ea580c 70%)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.25)",
        }}
      >
        <Flame style={{ width: size * 0.68, height: size * 0.68 }} className="text-amber-50" strokeWidth={2.4} />
      </span>
    );
  }
  if (base === "COPPER") {
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 select-none items-center justify-center rounded-full font-display font-extrabold"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(7, Math.round(size * 0.42)),
          color: "#fff7ed",
          background: "radial-gradient(circle at 35% 30%, #f0ab7a, #b45309 55%, #7c2d12)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.3), inset 0 -2px 4px rgba(0,0,0,0.35)",
        }}
      >
        Cu
      </span>
    );
  }
  if (base === "URNM") {
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-full"
        style={{
          width: size,
          height: size,
          background: "radial-gradient(circle at 35% 30%, #bef264, #4d7c0f 75%)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.25)",
        }}
      >
        <Radiation style={{ width: size * 0.68, height: size * 0.68 }} className="text-lime-50" strokeWidth={2.4} />
      </span>
    );
  }
  return null;
}

export default function CoinIcon({
  coin,
  size = 22,
}: {
  coin: string;
  size?: number;
}) {
  const base = baseTicker(coin);
  /* Icon candidates: full market id, base ticker, then k-prefixed meme
     units stripped (kPEPE -> PEPE). Missing icons answer 200 text/html
     from the Hyperliquid SPA, which fails image decode -> onError. */
  const candidates = [
    ...new Set([coin, base, base.replace(/^k(?=[A-Z])/, "")]),
  ];
  const [attempt, setAttempt] = useState(0);
  const custom = <CustomCoinGlyph base={base} size={size} />;
  if (custom.props && (base === "NATGAS" || base === "COPPER" || base === "URNM")) {
    return custom;
  }
  if (attempt >= candidates.length) {
    const hue = hueFromCoin(base);
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 select-none items-center justify-center rounded-full font-display font-extrabold"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(7, Math.round(size * 0.4)),
          color: `hsl(${hue} 85% 74%)`,
          backgroundColor: `hsl(${hue} 45% 20%)`,
          boxShadow: `inset 0 0 0 1px hsl(${hue} 60% 40%)`,
        }}
      >
        {base.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={candidates[attempt]}
      src={coinIconUrl(candidates[attempt])}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setAttempt((a) => a + 1)}
      className="shrink-0 rounded-full"
      style={{ width: size, height: size }}
    />
  );
}
