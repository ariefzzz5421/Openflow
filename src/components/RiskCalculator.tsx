"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  ChevronDown,
  Coins,
  Crosshair,
  Flame,
  Gauge,
  PiggyBank,
  Scale,
  Search,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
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

function StatRow({
  icon: Icon,
  label,
  value,
  accent = "text-zinc-100",
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-white/[0.05] py-1.5 first:border-t-0 first:pt-0 last:pb-0">
      <span className="flex min-w-0 items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-wider text-zinc-500">
        <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span className={`shrink-0 font-mono text-[12px] font-bold tabular-nums ${accent}`}>
        {value}
      </span>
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
  const [leverage, setLeverage] = useState(10);
  /* Position box: the user edits Size or Margin; the other follows via leverage. */
  const [sizeStr, setSizeStr] = useState("1000");
  const [marginStr, setMarginStr] = useState("");
  const anchorRef = useRef<"size" | "margin">("size");
  const lastCoinRef = useRef(coin);

  const selected = rows.find((r) => r.coin === coin) ?? null;
  const markPx = selected?.markPx ?? 0;
  const displayName = selected?.displayName ?? coin;
  const maxLeverage = selected?.maxLeverage ?? 40;
  const lev = Math.min(Math.max(1, leverage || 1), maxLeverage);

  /* When the token changes, seed entry from its mark price and clamp leverage. */
  useEffect(() => {
    if (lastCoinRef.current !== coin) {
      lastCoinRef.current = coin;
      setEntry(markPx > 0 ? String(markPx) : "");
      setStopLoss("");
      setExitPrice("");
      setSizeStr("1000");
      anchorRef.current = "size";
    }
  }, [coin, markPx]);
  useEffect(() => {
    if (leverage > maxLeverage) setLeverage(maxLeverage);
  }, [leverage, maxLeverage]);

  const ent = parseFloat(entry);
  const sl = parseFloat(stopLoss);
  const exit = parseFloat(exitPrice);
  const bal = parseFloat(balance);
  const risk = parseFloat(riskPct);
  const dirSign = direction === "long" ? 1 : -1;
  const hasEntry = Number.isFinite(ent) && ent > 0;
  const hasSl = Number.isFinite(sl) && sl > 0 && sl !== ent;
  const hasExit = Number.isFinite(exit) && exit > 0 && exit !== ent;

  /* ---- Position box numbers (size ⇄ margin via leverage) ---- */
  const posSize =
    anchorRef.current === "size"
      ? parseFloat(sizeStr)
      : parseFloat(marginStr) * lev;
  const posMargin =
    anchorRef.current === "margin"
      ? parseFloat(marginStr)
      : posSize / lev;
  const sizeField =
    anchorRef.current === "size"
      ? sizeStr
      : Number.isFinite(posSize)
        ? String(round2(posSize))
        : "";
  const marginField =
    anchorRef.current === "margin"
      ? marginStr
      : Number.isFinite(posMargin)
        ? String(round2(posMargin))
        : "";
  const hasPos = Number.isFinite(posSize) && posSize > 0 && hasEntry;
  const posQty = hasPos ? posSize / ent : null;
  const posFees = hasPos ? posSize * TAKER_FEE_RATE * 2 : null;
  const posPnl =
    hasPos && hasExit && posQty !== null
      ? posQty * (exit - ent) * dirSign - (posFees ?? 0)
      : null;
  const posLoss =
    hasPos && hasSl && posQty !== null
      ? -(posQty * Math.abs(ent - sl)) - (posFees ?? 0)
      : null;

  /* ---- Shared liquidation estimate ---- */
  const liq = useMemo(() => {
    if (!hasEntry) return null;
    const mm = 1 / (2 * maxLeverage);
    const price =
      direction === "long"
        ? ent * (1 - 1 / lev + mm)
        : ent * (1 + 1 / lev - mm);
    return {
      price: Math.max(0, price),
      distancePct: (Math.abs(ent - price) / ent) * 100,
    };
  }, [hasEntry, ent, direction, lev, maxLeverage]);

  /* ---- Risk box numbers (risk budget ÷ stop distance) ---- */
  const riskCalc = useMemo(() => {
    if (!hasEntry || !hasSl || !Number.isFinite(bal) || bal <= 0 || !Number.isFinite(risk) || risk <= 0) {
      return null;
    }
    const riskAmount = (bal * risk) / 100;
    const perUnitRisk = Math.abs(ent - sl);
    const qty = riskAmount / perUnitRisk;
    const sizeUsd = qty * ent;
    const margin = sizeUsd / lev;
    let netPnl: number | null = null;
    let rrRatio: number | null = null;
    let rMultiple: number | null = null;
    if (hasExit) {
      netPnl = qty * (exit - ent) * dirSign - sizeUsd * TAKER_FEE_RATE * 2;
      rrRatio = Math.abs(exit - ent) / perUnitRisk;
      rMultiple = netPnl / riskAmount;
    }
    return { riskAmount, qty, sizeUsd, margin, netPnl, rrRatio, rMultiple };
  }, [hasEntry, hasSl, hasExit, bal, risk, ent, sl, exit, dirSign, lev]);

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
          className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 font-sans text-[13px] font-bold tracking-tight transition-colors ${
            direction === "long"
              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
              : "border-[#27272a] text-zinc-500 hover:text-zinc-200"
          }`}
        >
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          Long
        </button>
        <button
          type="button"
          onClick={() => setDirection("short")}
          aria-pressed={direction === "short"}
          className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 font-sans text-[13px] font-bold tracking-tight transition-colors ${
            direction === "short"
              ? "border-red-400/40 bg-red-400/10 text-red-300"
              : "border-[#27272a] text-zinc-500 hover:text-zinc-200"
          }`}
        >
          <TrendingDown className="h-4 w-4" aria-hidden="true" />
          Short
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <NumberField label="Entry Price" value={entry} onChange={setEntry} prefix="$" />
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

      {/* Leverage control */}
      <div className="mt-2.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            <Gauge className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            Leverage
          </span>
          <span className="flex items-center gap-1 font-mono text-[13px] font-bold tabular-nums text-zinc-100">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={maxLeverage}
              value={leverage}
              onChange={(e) => setLeverage(parseInt(e.target.value, 10) || 1)}
              aria-label="Leverage"
              className="w-10 bg-transparent text-right outline-none"
            />
            <span className="text-zinc-500">x</span>
            <span className="text-[10px] font-medium text-zinc-600">
              / max {maxLeverage}x
            </span>
          </span>
        </div>
        <input
          type="range"
          min={1}
          max={maxLeverage}
          step={1}
          value={lev}
          onChange={(e) => setLeverage(parseInt(e.target.value, 10))}
          aria-label="Leverage slider"
          className="mt-2 w-full accent-emerald-400"
        />
        <div className="mt-1.5 flex gap-1.5">
          {[5, 10, 20, maxLeverage].map((v, i, arr) => (
            <button
              key={`${v}-${i}`}
              type="button"
              onClick={() => setLeverage(v)}
              className={`flex-1 rounded-md border py-1 font-mono text-[10.5px] font-semibold tabular-nums transition-colors ${
                lev === v
                  ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                  : "border-[#27272a] text-zinc-500 hover:text-zinc-200"
              }`}
            >
              {i === arr.length - 1 ? `MAX ${v}x` : `${v}x`}
            </button>
          ))}
        </div>
      </div>

      {/* Two calculation boxes: Position | Risk */}
      <div className="mt-3 grid grid-cols-2 items-start gap-2">
        {/* POSITION box */}
        <div className="min-w-0 rounded-xl border border-sky-400/25 bg-sky-400/[0.04] p-2.5">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            Position
          </p>
          <div className="mt-2 space-y-2">
            <NumberField
              label="Size (USD)"
              value={sizeField}
              onChange={(v) => {
                anchorRef.current = "size";
                setSizeStr(v);
              }}
              prefix="$"
            />
            <NumberField
              label="Margin (USD)"
              value={marginField}
              onChange={(v) => {
                anchorRef.current = "margin";
                setMarginStr(v);
              }}
              prefix="$"
            />
          </div>
          <div className="mt-2">
            <StatRow
              icon={Coins}
              label={`Qty ${displayName}`}
              value={
                posQty !== null
                  ? posQty.toLocaleString("en-US", { maximumFractionDigits: 5 })
                  : "—"
              }
            />
            <StatRow
              icon={Flame}
              label="Liq. Price"
              value={liq ? fmtPrice(liq.price) : "—"}
              accent="text-orange-300"
            />
            <StatRow
              icon={Target}
              label="PnL @ Exit"
              value={
                posPnl !== null
                  ? `${posPnl >= 0 ? "+" : "−"}${fmtUsdFull(Math.abs(posPnl)).replace("-", "")}`
                  : "—"
              }
              accent={
                posPnl === null
                  ? "text-zinc-100"
                  : posPnl >= 0
                    ? "text-emerald-300"
                    : "text-red-300"
              }
            />
            <StatRow
              icon={ShieldAlert}
              label="Loss @ SL"
              value={
                posLoss !== null
                  ? `−${fmtUsdFull(Math.abs(posLoss)).replace("-", "")}`
                  : "—"
              }
              accent={posLoss === null ? "text-zinc-100" : "text-red-300"}
            />
          </div>
        </div>

        {/* RISK box */}
        <div className="min-w-0 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.04] p-2.5">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            Risk
          </p>
          <div className="mt-2 space-y-2">
            <NumberField
              label="Balance (USD)"
              value={balance}
              onChange={setBalance}
              prefix="$"
            />
            <NumberField label="Risk %" value={riskPct} onChange={setRiskPct} step="0.1" />
          </div>
          <div className="mt-2">
            <StatRow
              icon={Scale}
              label="Size (USD)"
              value={riskCalc ? fmtUsdFull(riskCalc.sizeUsd) : "—"}
              accent="text-emerald-300"
            />
            <StatRow
              icon={PiggyBank}
              label={`Margin @ ${lev}x`}
              value={riskCalc ? fmtUsdFull(riskCalc.margin) : "—"}
            />
            <StatRow
              icon={ShieldAlert}
              label="Risk Amount"
              value={riskCalc ? fmtUsdFull(riskCalc.riskAmount) : "—"}
              accent="text-red-300"
            />
            <StatRow
              icon={Target}
              label="PnL @ Exit"
              value={
                riskCalc?.netPnl != null
                  ? `${riskCalc.netPnl >= 0 ? "+" : "−"}${fmtUsdFull(Math.abs(riskCalc.netPnl)).replace("-", "")}`
                  : "—"
              }
              accent={
                riskCalc?.netPnl == null
                  ? "text-zinc-100"
                  : riskCalc.netPnl >= 0
                    ? "text-emerald-300"
                    : "text-red-300"
              }
            />
            <StatRow
              icon={Crosshair}
              label="Reward : Risk"
              value={
                riskCalc?.rrRatio != null
                  ? `${riskCalc.rrRatio.toFixed(2)} : 1${riskCalc.rMultiple != null ? ` · ${riskCalc.rMultiple >= 0 ? "+" : ""}${riskCalc.rMultiple.toFixed(2)}R` : ""}`
                  : "—"
              }
            />
          </div>
        </div>
      </div>
    </section>
  );
}
