/**
 * Quick-pick sample traders for the Hyperliquid 0x scanner.
 *
 * Each address was verified active on Hyperliquid (open perp positions
 * via clearinghouseState) on 2026-12-16 before being listed here:
 *  - Whale #1:      ~$7.1M account, 4 positions, max 5x
 *  - High-Lev #2:   ~$15.0M account, BTC 40x / ETH 25x
 *  - Perp Degens #3: ~$105K account, BTC 40x + HYPE 10x, ~72% margin used
 * Positions change over time; the scanner always reads live data and
 * reports an honest empty state if a wallet has since gone flat.
 */
export const SCANNER_QUICK_PICKS: {
  label: string;
  blurb: string;
  address: string;
}[] = [
  {
    label: "Whale #1",
    blurb: "Sample · large account, low leverage",
    address: "0x5323b92268b4e140ac2133c677e991cd9ad1b23c",
  },
  {
    label: "High-Lev #2",
    blurb: "Sample · BTC 40x whale book",
    address: "0xca4903c207a0df58bf37d4bc8bbc5210726f53c8",
  },
  {
    label: "Perp Degens #3",
    blurb: "Sample · small account, max leverage",
    address: "0xbd49d787655919f7ccf051d372a15e4363dd3d01",
  },
];
