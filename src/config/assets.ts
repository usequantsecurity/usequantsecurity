/*
 * Assets a QuantSecurity snapshot covers on Robinhood Chain (chain 4663): ETH plus ten official Robinhood stock tokens, each
 * with its Chainlink USD feed. Every address was read from the chain on 10 Dec 2026 (scripts/check-onchain.mjs, output in
 * referensi/onchain-check-1012.txt): each token is a beacon proxy with the official proxy codehash, its ERC-1967 beacon slot
 * holds the official Robinhood stock token beacon, it has a minted supply and a name ending in "• Robinhood Token"; each
 * feed answers description() with the same ticker and 8 decimals. A ticker alone is never used to find a token.
 */

export type StockAsset = {
  symbol: string;
  name: string;
  token: `0x${string}`;
  /** Chainlink standard proxy for <SYMBOL> / USD on Robinhood Chain. */
  feed: `0x${string}`;
  feedDescription: string;
};

/** Official Robinhood stock token beacon (ERC-1967 beacon slot of every official stock token). */
export const BEACON = "0xe10b6f6b275de231345c20d14ab812db62151b00";
/** Runtime codehash of the official stock token beacon proxy. */
export const PROXY_CODEHASH = "0x6c1fdd40002dcb440c7fff6a84171404d279ccb057803b65826f7546acd65630";
/** Chainlink ETH / USD standard proxy on Robinhood Chain (8 decimals). */
export const ETH_USD_FEED = "0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9";
export const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";

export const ASSETS: StockAsset[] = [
  { symbol: "TSLA", name: "Tesla", token: "0x322f0929c4625ed5bad873c95208d54e1c003b2d", feed: "0x4A1166a659A55625345e9515b32adECea5547C38", feedDescription: "RHTSLA / USD" },
  { symbol: "NVDA", name: "NVIDIA", token: "0xd0601ce157db5bdc3162bbac2a2c8af5320d9eec", feed: "0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15", feedDescription: "RHNVDA / USD" },
  { symbol: "AAPL", name: "Apple", token: "0xaf3d76f1834a1d425780943c99ea8a608f8a93f9", feed: "0x6B22A786bAa607d76728168703a39Ea9C99f2cD0", feedDescription: "Robinhood AAPL / USD" },
  { symbol: "META", name: "Meta Platforms", token: "0xc0d6457c16cc70d6790dd43521c899c87ce02f35", feed: "0x7C38C00C30BEe9378381E7B6135d7283356D71b1", feedDescription: "Robinhood META / USD" },
  { symbol: "GOOGL", name: "Alphabet Class A", token: "0x2e0847e8910a9732eb3fb1bb4b70a580adad4fe3", feed: "0xF6f373a037c30F0e5010d854385cA89185AE638b", feedDescription: "Robinhood GOOGL / USD" },
  { symbol: "AMZN", name: "Amazon", token: "0x12f190a9f9d7d37a250758b26824b97ce941bf54", feed: "0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C", feedDescription: "Robinhood AMZN / USD" },
  { symbol: "MSFT", name: "Microsoft", token: "0xe93237c50d904957cf27e7b1133b510c669c2e74", feed: "0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E", feedDescription: "RHMSFT / USD" },
  { symbol: "SPY", name: "SPDR S&P 500 ETF Trust", token: "0x117cc2133c37b721f49de2a7a74833232b3b4c0c", feed: "0x319724394D3A0e3669269846abE664Cd621f9f6A", feedDescription: "RHSPY / USD" },
  { symbol: "QQQ", name: "Invesco QQQ", token: "0xd5f3879160bc7c32ebb4dc785f8a4f505888de68", feed: "0x80901d846d5D7B030F26B480776EE3b29374C2ae", feedDescription: "Robinhood QQQ / USD" },
  { symbol: "COIN", name: "Coinbase", token: "0x6330d8c3178a418788df01a47479c0ce7ccf450b", feed: "0xA3a468A452940B7D6b69991207B508c609a98Ef2", feedDescription: "Robinhood COIN / USD" },
];

/** Snapshot asset order: ETH first (address(0)), then the stock tokens in the order above. */
export const SNAPSHOT_ASSETS: { symbol: string; address: `0x${string}`; decimals: number; feed: `0x${string}` }[] = [
  { symbol: "ETH", address: "0x0000000000000000000000000000000000000000", decimals: 18, feed: ETH_USD_FEED as `0x${string}` },
  ...ASSETS.map((a) => ({ symbol: a.symbol, address: a.token, decimals: 18, feed: a.feed })),
];

export const assetByAddress = (addr: string) => SNAPSHOT_ASSETS.find((a) => a.address.toLowerCase() === addr.toLowerCase()) ?? null;
