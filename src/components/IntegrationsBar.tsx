"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { INTEGRATIONS, type Integration } from "@/lib/integrations";
import { HypeMark } from "@/components/CoinIcon";

function BrandIcon({ item }: { item: Integration }) {
  const [stage, setStage] = useState(0);
  if (stage === 2) {
    return (
      <span
        aria-hidden="true"
        className="flex h-6 w-6 shrink-0 select-none items-center justify-center rounded-md bg-zinc-800 font-display text-[11px] font-bold text-zinc-300"
      >
        {item.name.charAt(0)}
      </span>
    );
  }
  const src =
    stage === 0
      ? item.iconUrl
      : `https://www.google.com/s2/favicons?domain=${item.domain}&sz=128`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={24}
      height={24}
      loading="lazy"
      onError={() => setStage((s) => s + 1)}
      className="h-6 w-6 shrink-0 rounded-md"
    />
  );
}

/**
 * Strip of third-party wallets/apps where these same Hyperliquid perp
 * markets can be traded natively. Fees shown are each app's builder fee
 * on top of Hyperliquid's own fee.
 */
export default function IntegrationsBar() {
  return (
    <section
      aria-label="Apps and wallets with Hyperliquid perps trading"
      className="flex min-w-0 items-center gap-3 border-t border-[var(--of-border)] bg-[var(--of-header)] px-4 py-2"
    >
      <span className="hidden shrink-0 items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-zinc-500 min-[420px]:inline-flex">
        <HypeMark size={14} />
        TRADE ON
      </span>
      {/* Market tape: two copies of the list slide in a seamless loop;
          hovering pauses the tape. */}
      <div className="tape-mask min-w-0 flex-1 overflow-hidden">
        <div className="tape-track flex w-max items-center gap-2 pr-2">
          {[...INTEGRATIONS, ...INTEGRATIONS].map((item, i) => (
            <a
              key={`${item.name}-${i}`}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-hidden={i >= INTEGRATIONS.length}
              tabIndex={i >= INTEGRATIONS.length ? -1 : undefined}
              className="group flex shrink-0 items-center gap-2.5 rounded-xl border border-[var(--of-border)] bg-[var(--of-surface)] py-1.5 pl-2 pr-2.5 transition-colors hover:border-zinc-600"
            >
              <BrandIcon item={item} />
              <span className="min-w-0">
                <span className="flex items-center gap-1 font-sans text-[12px] font-bold leading-tight tracking-tight text-zinc-100">
                  {item.name}
                  <ArrowUpRight
                    className="h-3 w-3 text-zinc-600 transition-colors group-hover:text-zinc-300"
                    aria-hidden="true"
                  />
                </span>
                <span className="block font-mono text-[9.5px] leading-tight tabular-nums text-zinc-500">
                  {item.kind} · {item.feeLabel}
                </span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
