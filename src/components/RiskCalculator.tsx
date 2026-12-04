"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, ChevronDown, Search } from "lucide-react";
import { fmtPrice, fmtUsdFull, type AssetRow } from "@/lib/hyperliquid";
import CoinIcon from "@/components/CoinIcon";

/** Hyperliquid base-tier fees (tier 0): maker 0.015%, taker 0.045%. */
const MAKER_FEE_RATE = 0.00015;
const TAKER_FEE_RATE = 0.00045;

interface RiskCalculatorProps {
  /** All markets, for the token picker. */
  rows: AssetRow[];
  /** Currently inspected market (full API id). */
  coin: string;
  /** Switch the whole terminal to another market. */
  onSelectCoin: (coin: string) => void;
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

/** Token picker: dropdown with official icon, name, class and max leverage. */
function TokenDropdown({
  rows,
  coin,
  onSelectCoin,
}: {
  rows: AssetRow[];
  coin: string;
  onSelectCoin: (coin: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const selected = rows.find((r) => r.coin === coin) ?? null;

  const options = useMemo(() => {
    const q = filter.trim().toUpperCase();
    return [...rows]
      .sort((a, b) => b.oiUsd - a.oiUsd)
      .filter(
        (r) =>
          !q ||
          r.displayName.includes(q) ||
          r.coin.toUpperCase().includes(q),
      )
      .slice(0, 80);
  }, [rows, filter]);

  return (
    <div className="relative">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        Token
      </span>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-2 text-left outline-none transition-colors focus:border-emerald-400/50"
      >
        {selected ? (
          <>
            <CoinIcon coin={selected.coin} size={24} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-sans text-[13px] font-bold tracking-tight text-zinc-50">
                {selected.displayName}
                {selected.assetClass !== "Crypto" && (
                  <span className="ml-1.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                    {selected.assetClass}
                    {selected.dex ? ` · ${selected.dex}` : ""}
                  </span>
                )}
              </span>
              <span className="block font-mono text-[10px] tabular-nums text-zinc-500">
                Mark {fmtPrice(selected.markPx)}
              </span>
            </span>
            <span className="shrink-0 rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-zinc-300 ring-1 ring-white/10">
              {selected.maxLeverage}x
            </span>
          </>
        ) : (
          <span className="flex-1 text-sm text-zinc-500">Select token</span>
        )}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-xl border border-[#27272a] bg-[#101012] shadow-2xl shadow-black/60">
            <div className="relative border-b border-[#27272a]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search token"
                aria-label="Search token"
                className="w-full bg-transparent py-2 pl-8 pr-2.5 text-[13px] text-zinc-100 outline-none placeholder:text-zinc-600"
              />
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
              {options.map((r) => (
                <button
                  key={r.coin}
                  type="button"
                  onClick={() => {
                    onSelectCoin(r.coin);
                    setOpen(false);
                    setFilter("");
                  }}
                  className={`flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left transition-colors ${
                    r.coin === coin ? "bg-emerald-400/[0.08]" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <CoinIcon coin={r.coin} size={22} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-sans text-[13px] font-bold tracking-tight text-zinc-100">
                      {r.displayName}
                      {r.assetClass !== "Crypto" && (
                        <span className="ml-1.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                          {r.assetClass}
                          {r.dex ? ` · ${r.dex}` : ""}
                        </span>
                      )}
                    </span>
                    <span className="block font-mono text-[10px] tabular-nums text-zinc-500">
                      {fmtPrice(r.markPx)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-zinc-400">
                    {r.maxLeverage}x
                  </span>
                </button>
              ))}
              {options.length === 0 && (
                <p className="px-3 py-3 text-xs text-zinc-600">No token matches.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function RiskCalculator({
  rows,
  coin,
  onSelectCoin,
}: RiskCalculatorProps) {
  const [balance, setBalance] = useState("125");
  const [riskPct, setRiskPct] = useState("5");
  const [entry, setEntry] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [exitPrice, setExitPrice] = useState("");
  const [direction, setDirection] = useState<"long" | "short">("long");
  const lastCoinRef = useRef(coin);

  const selected = rows.find((r) => r.coin === coin) ?? null;
  const markPx = selected?.markPx ?? 0;
  const displayName = selected?.displayName ?? coin;

  /* When the token changes, seed entry from its mark price. */
  useEffect(() => {
    if (lastCoinRef.current !== coin) {
      lastCoinRef.current = coin;
      setEntry(markPx > 0 ? String(markPx) : "");
      setStopLoss("");
      setExitPrice("");
    }
  }, [coin, markPx]);

  const calc = useMemo(() => {
    const bal = parseFloat(balance);
    const risk = parseFloat(riskPct);
    const ent = parseFloat(entry);
    const sl = parseFloat(stopLoss);
    const exit = parseFloat(exitPrice);
    const dirSign = direction === "long" ? 1 : -1;

    /* Position sizing needs a balance, an entry and a stop loss. */
    let sizing: {
      riskAmount: number;
      qty: number;
      sizeUsd: number;
      stopDistancePct: number;
      margins: { lev: number; margin: number }[];
      makerFee: number;
      takerFee: number;
    } | null = null;
    if (
      Number.isFinite(bal) &&
      Number.isFinite(risk) &&
      Number.isFinite(ent) &&
      Number.isFinite(sl) &&
      ent > 0 &&
      sl > 0 &&
      ent !== sl
    ) {
      const riskAmount = (bal * risk) / 100;
      const perUnitRisk = Math.abs(ent - sl);
      const qty = riskAmount / perUnitRisk;
      const sizeUsd = qty * ent;
      sizing = {
        riskAmount,
        qty,
        sizeUsd,
        stopDistancePct: (perUnitRisk / ent) * 100,
        margins: [10, 20, 30].map((lev) => ({ lev, margin: sizeUsd / lev })),
        makerFee: sizeUsd * MAKER_FEE_RATE,
        takerFee: sizeUsd * TAKER_FEE_RATE,
      };
    }

    /* Exit outcome needs an entry and an exit price; the USD figures
       also use the sized quantity when a stop loss is set. */
    let exitOutcome: {
      movePct: number;
      grossPnl: number | null;
      fees: number | null;
      netPnl: number | null;
      rMultiple: number | null;
      rrRatio: number | null;
    } | null = null;
    if (Number.isFinite(ent) && Number.isFinite(exit) && ent > 0 && exit > 0 && exit !== ent) {
      const movePct = ((exit - ent) / ent) * 100 * dirSign;
      let grossPnl: number | null = null;
      let fees: number | null = null;
      let netPnl: number | null = null;
      let rMultiple: number | null = null;
      let rrRatio: number | null = null;
      if (sizing) {
        grossPnl = sizing.qty * (exit - ent) * dirSign;
        fees = sizing.sizeUsd * TAKER_FEE_RATE * 2; // taker in + out
        netPnl = grossPnl - fees;
        rMultiple = sizing.riskAmount > 0 ? netPnl / sizing.riskAmount : null;
        const stopDist = Math.abs(ent - sl);
        rrRatio = stopDist > 0 ? Math.abs(exit - ent) / stopDist : null;
      }
      exitOutcome = { movePct, grossPnl, fees, netPnl, rMultiple, rrRatio };
    }

    return { sizing, exitOutcome };
  }, [balance, riskPct, entry, stopLoss, exitPrice, direction]);

  const result = calc.sizing;

  return (
    <section aria-label="Position and risk calculator" className="p-4">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
        <Calculator className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        Position &amp; Risk Calculator
      </h3>

      <div className="mt-3">
        <TokenDropdown rows={rows} coin={coin} onSelectCoin={onSelectCoin} />
      </div>

      {/* Direction toggle */}
      <div className="mt-2.5 grid grid-cols-2 gap-2" role="group" aria-label="Position direction">
        <button
          type="button"
          onClick={() => setDirection("long")}
          aria-pressed={direction === "long"}
          className={`rounded-lg border py-2 font-sans text-[13px] font-bold tracking-tight transition-colors ${
            direction === "long"
              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
              : "border-[#27272a] text-zinc-500 hover:text-zinc-200"
          }`}
        >
          Long
        </button>
        <button
          type="button"
          onClick={() => setDirection("short")}
          aria-pressed={direction === "short"}
          className={`rounded-lg border py-2 font-sans text-[13px] font-bold tracking-tight transition-colors ${
            direction === "short"
              ? "border-red-400/40 bg-red-400/10 text-red-300"
              : "border-[#27272a] text-zinc-500 hover:text-zinc-200"
          }`}
        >
          Short
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <NumberField label="Account Balance" value={balance} onChange={setBalance} prefix="$" />
        <NumberField label="Risk %" value={riskPct} onChange={setRiskPct} step="0.1" />
        <NumberField
          label="Entry Price"
          value={entry}
          onChange={setEntry}
          prefix="$"
        />
        <NumberField label="Stop Loss" value={stopLoss} onChange={setStopLoss} prefix="$" />
        <div className="col-span-2">
          <NumberField
            label="Exit Price (Take Profit)"
            value={exitPrice}
            onChange={setExitPrice}
            prefix="$"
          />
        </div>
      </div>
      <button
        type="button"
        onClick={() => setEntry(markPx > 0 ? String(markPx) : "")}
        className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500 underline decoration-zinc-700 underline-offset-2 transition-colors hover:text-zinc-300"
      >
        Entry = mark {fmtPrice(markPx)}
      </button>

      {result && (
        <div className="mt-3 space-y-2.5">
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
              Recommended Position Size
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-300">
              {fmtUsdFull(result.sizeUsd)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
              Qty {result.qty.toLocaleString("en-US", { maximumFractionDigits: 6 })} {displayName}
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
      )}

      {calc.exitOutcome && (
        <div
          className={`mt-2.5 rounded-xl border px-3.5 py-3 ${
            (calc.exitOutcome.netPnl ?? calc.exitOutcome.movePct) >= 0
              ? "border-emerald-400/20 bg-emerald-400/[0.06]"
              : "border-red-400/20 bg-red-400/[0.06]"
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            If exit hits — {direction}
          </p>
          {calc.exitOutcome.netPnl !== null ? (
            <>
              <p
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                  calc.exitOutcome.netPnl >= 0 ? "text-emerald-300" : "text-red-300"
                }`}
              >
                {calc.exitOutcome.netPnl >= 0 ? "+" : "−"}
                {fmtUsdFull(Math.abs(calc.exitOutcome.netPnl)).replace("-", "")} net PnL
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                Gross {fmtUsdFull(calc.exitOutcome.grossPnl ?? 0)}
                {" · "}Fees −{fmtUsdFull(calc.exitOutcome.fees ?? 0)} (taker in/out)
                {calc.exitOutcome.rMultiple !== null && (
                  <>
                    {" · "}
                    <span className={calc.exitOutcome.rMultiple >= 0 ? "text-emerald-300" : "text-red-300"}>
                      {calc.exitOutcome.rMultiple >= 0 ? "+" : ""}
                      {calc.exitOutcome.rMultiple.toFixed(2)}R
                    </span>
                  </>
                )}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                Price move {calc.exitOutcome.movePct >= 0 ? "+" : ""}
                {calc.exitOutcome.movePct.toFixed(2)}%
                {calc.exitOutcome.rrRatio !== null && (
                  <> · Reward : Risk {calc.exitOutcome.rrRatio.toFixed(2)} : 1</>
                )}
              </p>
            </>
          ) : (
            <p className="mt-0.5 font-mono text-[13px] tabular-nums text-zinc-300">
              Price move {calc.exitOutcome.movePct >= 0 ? "+" : ""}
              {calc.exitOutcome.movePct.toFixed(2)}% — set a stop loss to size
              the position and see the USD PnL.
            </p>
          )}
        </div>
      )}

      {!result && !calc.exitOutcome && (
        <p className="mt-3 rounded-lg border border-dashed border-[#27272a] px-3 py-2.5 text-xs leading-relaxed text-zinc-500">
          Set an entry and a stop loss to size the position, and an exit price
          to preview the PnL.
        </p>
      )}
    </section>
  );
}
