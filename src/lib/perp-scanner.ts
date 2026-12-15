/**
 * FOMO & Perp Position Danger Scanner scoring.
 *
 * Deterministic 0–100 danger score per position, weighted:
 *   45% liquidation distance (liquidationPx vs markPx)
 *   35% margin usage + effective leverage (marginUsed / accountValue,
 *       capital concentration and funding burden folded in)
 *   20% FOMO chase entry (entryPx near the 24h high for longs / low
 *       for shorts)
 * Overall wallet score = 60% worst position + 40% notional-weighted
 * average, so one position near liquidation cannot hide behind others.
 */

export interface PerpPosition {
  coin: string;
  dex: string;
  side: "LONG" | "SHORT";
  sizeBase: number;
  sizeUsd: number;
  leverage: number;
  entryPx: number;
  markPx: number;
  liquidationPx: number | null;
  marginUsed: number;
  unrealizedPnl: number;
  /** Hourly funding rate in percent, when known from the screener. */
  fundingPct: number | null;
  /** 24h high/low of the coin, when candle data is available. */
  high24h: number | null;
  low24h: number | null;
}

export interface WalletSnapshot {
  address: string;
  accountValue: number;
  totalMarginUsed: number;
  positions: PerpPosition[];
  /** True when this is clearly-labeled sample/demo data, not a live wallet. */
  demo: boolean;
}

export interface PositionScore {
  position: PerpPosition;
  score: number;
  liqDistancePct: number | null;
  factors: { label: string; points: number; weight: number; detail: string }[];
  warnings: string[];
}

export type DangerBadge = "LOW RISK" | "MODERATE" | "HIGH FOMO" | "REKT IMMINENT";

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

export function badgeFor(score: number): DangerBadge {
  if (score >= 75) return "REKT IMMINENT";
  if (score >= 55) return "HIGH FOMO";
  if (score >= 30) return "MODERATE";
  return "LOW RISK";
}

export function scorePosition(
  p: PerpPosition,
  wallet: { accountValue: number; totalNotionalUsd: number },
): PositionScore {
  const warnings: string[] = [];

  /* 45% — liquidation distance */
  let liqDistancePct: number | null = null;
  let liqScore = 35; // unknown liquidation price: neutral-cautious
  let liqDetail = "Liquidation price not reported";
  if (p.liquidationPx !== null && p.liquidationPx > 0 && p.markPx > 0) {
    liqDistancePct = (Math.abs(p.markPx - p.liquidationPx) / p.markPx) * 100;
    liqScore = clamp(100 * (1 - Math.min(liqDistancePct, 25) / 25));
    liqDetail = `${liqDistancePct.toFixed(2)}% from liquidation`;
    if (liqDistancePct < 5) {
      warnings.push(
        `${p.coin} is ${liqDistancePct.toFixed(2)}% from liquidation — a small adverse move wipes the margin.`,
      );
    }
  }

  /* 35% — margin usage + leverage (concentration/funding folded in below) */
  const marginRatio =
    wallet.accountValue > 0 ? p.marginUsed / wallet.accountValue : 0;
  const levScore = clamp(
    clamp(((p.leverage - 1) / 24) * 100) * 0.6 + clamp(marginRatio * 100) * 0.4,
  );
  const levDetail = `${p.leverage}x leverage · ${(marginRatio * 100).toFixed(1)}% of account as margin`;
  if (p.leverage >= 20) {
    warnings.push(`${p.coin} runs ${p.leverage}x leverage — volatility tolerance is minimal.`);
  }

  /* 20% — FOMO entry vs 24h range */
  let fomoScore = 30;
  let fomoDetail = "24h range unavailable";
  if (
    p.high24h !== null &&
    p.low24h !== null &&
    p.high24h > p.low24h &&
    p.entryPx > 0
  ) {
    const percentile = clamp(
      ((p.entryPx - p.low24h) / (p.high24h - p.low24h)) * 100,
    );
    const chase = p.side === "LONG" ? percentile : 100 - percentile;
    fomoScore = clamp(((chase - 70) / 30) * 100);
    fomoDetail =
      p.side === "LONG"
        ? `Entry at the ${percentile.toFixed(0)}th percentile of the 24h range`
        : `Entry at the ${percentile.toFixed(0)}th percentile of the 24h range (short)`;
    if (chase >= 90) {
      warnings.push(
        `${p.coin} looks like a FOMO chase entry — opened ${p.side === "LONG" ? "near the 24h high" : "near the 24h low"}.`,
      );
    }
  }

  /* concentration + funding burden, folded into the margin factor */
  const concentration =
    wallet.totalNotionalUsd > 0 ? p.sizeUsd / wallet.totalNotionalUsd : 0;
  const fundingBurden =
    p.fundingPct === null ? 25 : clamp((Math.abs(p.fundingPct) / 0.05) * 100);
  const concScore = clamp(concentration * 100 * 0.7 + fundingBurden * 0.3);
  const concDetail = `${(concentration * 100).toFixed(0)}% of wallet notional${
    p.fundingPct === null
      ? " · funding unknown"
      : ` · funding ${p.fundingPct >= 0 ? "+" : ""}${p.fundingPct.toFixed(4)}%/h`
  }`;
  if (concentration >= 0.8 && wallet.totalNotionalUsd > p.sizeUsd) {
    warnings.push(`${p.coin} concentrates ${(concentration * 100).toFixed(0)}% of the wallet's notional.`);
  }

  const marginScore = clamp(levScore * 0.75 + concScore * 0.25);
  const factors = [
    { label: "Liquidation distance", points: liqScore, weight: 45, detail: liqDetail },
    {
      label: "Margin & leverage",
      points: marginScore,
      weight: 35,
      detail: `${levDetail} · ${concDetail}`,
    },
    { label: "FOMO chase entry", points: fomoScore, weight: 20, detail: fomoDetail },
  ];
  const score = Math.round(
    factors.reduce((acc, f) => acc + (f.points * f.weight) / 100, 0),
  );
  return { position: p, score, liqDistancePct, factors, warnings };
}

export function scoreWallet(wallet: WalletSnapshot): {
  score: number;
  badge: DangerBadge;
  positions: PositionScore[];
  warnings: string[];
} {
  const totalNotionalUsd = wallet.positions.reduce((a, p) => a + p.sizeUsd, 0);
  const positions = wallet.positions
    .map((p) =>
      scorePosition(p, { accountValue: wallet.accountValue, totalNotionalUsd }),
    )
    .sort((a, b) => b.score - a.score);
  if (positions.length === 0) {
    return { score: 0, badge: "LOW RISK", positions, warnings: [] };
  }
  const worst = positions[0].score;
  const weighted =
    totalNotionalUsd > 0
      ? positions.reduce(
          (a, ps) => a + ps.score * (ps.position.sizeUsd / totalNotionalUsd),
          0,
        )
      : worst;
  const score = Math.round(0.6 * worst + 0.4 * weighted);
  return {
    score,
    badge: badgeFor(score),
    positions,
    warnings: positions.flatMap((ps) => ps.warnings),
  };
}
