"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator } from "lucide-react";
import { fmtPrice, fmtUsdFull } from "@/lib/hyperliquid";

/** Hyperliquid base-tier fees (tier 0): maker 0.015%, taker 0.045%. */
const MAKER_FEE_RATE = 0.00015;
const TAKER_FEE_RATE = 0.00045;

interface RiskCalculatorProps {
  coin: string;
  markPx: number;
}

function NumberField({
  label,
  value,
  onChange,
  step,
  prefix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step?: string;
  prefix?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        {label}
      </span>
      <span className="relative block">
        {prefix && (
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-zinc-500">
            {prefix}
          </span>
        )}
        <input
          type="number"
          inputMode="decimal"
          step={step ?? "any"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-lg border border-[#27272a] bg-[#09090b] py-2 pr-2.5 font-mono text-[13px] tabular-nums text-zinc-100 outline-none transition-colors focus:border-emerald-400/50 ${
            prefix ? "pl-6" : "pl-2.5"
          }`}
        />
      </span>
    </label>
  );
}

export default function RiskCalculator({ coin, markPx }: RiskCalculatorProps) {
  const [balance, setBalance] = useState("125");
  const [riskPct, setRiskPct] = useState("5");
  const [entry, setEntry] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const lastCoinRef = useRef(coin);

  /* When the inspected coin changes, seed entry from its mark price. */
  useEffect(() => {
    if (lastCoinRef.current !== coin) {
      lastCoinRef.current = coin;
      setEntry(markPx > 0 ? String(markPx) : "");
      setStopLoss("");
    }
  }, [coin, markPx]);

  const result = useMemo(() => {
    const bal = parseFloat(balance);
    const risk = parseFloat(riskPct);
    const ent = parseFloat(entry);
    const sl = parseFloat(stopLoss);
    if (
      !Number.isFinite(bal) ||
      !Number.isFinite(risk) ||
      !Number.isFinite(ent) ||
      !Number.isFinite(sl) ||
      ent <= 0 ||
      sl <= 0 ||
      ent === sl
    ) {
      return null;
    }
    const riskAmount = (bal * risk) / 100;
    const perUnitRisk = Math.abs(ent - sl);
    const qty = riskAmount / perUnitRisk;
    const sizeUsd = qty * ent;
    return {
      riskAmount,
      qty,
      sizeUsd,
      stopDistancePct: (perUnitRisk / ent) * 100,
      margins: [10, 20, 30].map((lev) => ({ lev, margin: sizeUsd / lev })),
      makerFee: sizeUsd * MAKER_FEE_RATE,
      takerFee: sizeUsd * TAKER_FEE_RATE,
    };
  }, [balance, riskPct, entry, stopLoss]);

  return (
    <section aria-label="Position and risk calculator" className="p-4">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
        <Calculator className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        Position &amp; Risk — {coin}
      </h3>

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <NumberField label="Account Balance" value={balance} onChange={setBalance} prefix="$" />
        <NumberField label="Risk %" value={riskPct} onChange={setRiskPct} step="0.1" />
        <NumberField
          label="Entry Price"
          value={entry}
          onChange={setEntry}
          prefix="$"
        />
        <NumberField label="Stop Loss" value={stopLoss} onChange={setStopLoss} prefix="$" />
      </div>
      <button
        type="button"
        onClick={() => setEntry(markPx > 0 ? String(markPx) : "")}
        className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500 underline decoration-zinc-700 underline-offset-2 transition-colors hover:text-zinc-300"
      >
        Entry = mark {fmtPrice(markPx)}
      </button>

      {result ? (
        <div className="mt-3 space-y-2.5">
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
              Recommended Position Size
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-300">
              {fmtUsdFull(result.sizeUsd)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
              Qty {result.qty.toLocaleString("en-US", { maximumFractionDigits: 6 })} {coin}
              {" · "}Risk {fmtUsdFull(result.riskAmount)}
              {" · "}Stop distance {result.stopDistancePct.toFixed(2)}%
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {result.margins.map(({ lev, margin }) => (
              <div
                key={lev}
                className="rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-2 text-center"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Margin {lev}x
                </p>
                <p className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-zinc-100">
                  {fmtUsdFull(margin)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 font-mono text-[11px] tabular-nums">
            <span className="text-zinc-500">
              Maker fee <span className="text-zinc-300">{fmtUsdFull(result.makerFee)}</span>
            </span>
            <span className="text-zinc-500">
              Taker fee <span className="text-zinc-300">{fmtUsdFull(result.takerFee)}</span>
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-lg border border-dashed border-[#27272a] px-3 py-2.5 text-xs leading-relaxed text-zinc-500">
          Set an entry and a stop loss to size the position from your risk budget.
        </p>
      )}
    </section>
  );
}
