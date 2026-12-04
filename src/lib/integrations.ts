/**
 * Third-party wallets and apps with native Hyperliquid perps trading
 * (orders route to Hyperliquid's order book via builder codes).
 * Builder fees verified 2026-12-05 from each project's docs / press:
 * Phantom 0.05% (The Block, Jul 2025), MetaMask 0.1% (CoinDesk, Oct 2025),
 * Rabby 0.04% (Rabby help center), Zerion 0.04% (Zerion help center),
 * fomo up to 0.05% (fomo help center), Based 0.025% (Based docs),
 * Trust Wallet 0.1% (DefiLlama builder revenue + wallet comparisons),
 * Bitget Wallet 0.06–0.09% all-in perps fee (Bitget Wallet, Dec 2025).
 */
export interface Integration {
  name: string;
  kind: "Official app" | "Wallet" | "Trading app";
  /** Builder fee (or fee note) charged on top of Hyperliquid's own fee. */
  feeLabel: string;
  url: string;
  /** Official brand icon served from the project's own domain. */
  iconUrl: string;
  /** Domain used for the favicon fallback. */
  domain: string;
}

export const INTEGRATIONS: Integration[] = [
  {
    name: "Hyperliquid",
    kind: "Official app",
    feeLabel: "No builder fee",
    url: "https://app.hyperliquid.xyz",
    iconUrl: "https://app.hyperliquid.xyz/coins/HYPE.svg",
    domain: "hyperliquid.xyz",
  },
  {
    name: "Phantom",
    kind: "Wallet",
    feeLabel: "+0.05% builder fee",
    url: "https://phantom.com",
    iconUrl:
      "https://www.google.com/s2/favicons?domain=phantom.com&sz=128",
    domain: "phantom.com",
  },
  {
    name: "MetaMask",
    kind: "Wallet",
    feeLabel: "+0.1% builder fee",
    url: "https://metamask.io",
    iconUrl: "https://metamask.com/favicon.ico",
    domain: "metamask.io",
  },
  {
    name: "Rabby",
    kind: "Wallet",
    feeLabel: "+0.04% builder fee",
    url: "https://rabby.io",
    iconUrl: "https://www.google.com/s2/favicons?domain=rabby.io&sz=128",
    domain: "rabby.io",
  },
  {
    name: "Zerion",
    kind: "Wallet",
    feeLabel: "+0.04% builder fee",
    url: "https://zerion.io",
    iconUrl: "https://zerion.io/favicon.ico",
    domain: "zerion.io",
  },
  {
    name: "fomo",
    kind: "Trading app",
    feeLabel: "Up to +0.05% builder fee",
    url: "https://fomo.family",
    iconUrl: "https://fomo.family/apple-touch-icon.png",
    domain: "fomo.family",
  },
  {
    name: "Based",
    kind: "Trading app",
    feeLabel: "+0.025% builder fee",
    url: "https://based.one",
    iconUrl: "https://based.one/apple-touch-icon.png",
    domain: "based.one",
  },
  {
    name: "Bitget Wallet",
    kind: "Wallet",
    feeLabel: "0.06–0.09% all-in perps fee",
    url: "https://web3.bitget.com",
    iconUrl: "https://web3.bitget.com/apple-touch-icon.png",
    domain: "web3.bitget.com",
  },
  {
    name: "Trust Wallet",
    kind: "Wallet",
    feeLabel: "+0.1% builder fee",
    url: "https://trustwallet.com",
    iconUrl: "https://trustwallet.com/favicon.ico",
    domain: "trustwallet.com",
  },
];
