// Single place to change project identity. Everything on the site reads from here.
// To publish the real token contract address, replace the value of CA below. The header pill, the footer, the token page
// and every explorer link derive from it. Anything that is not a 0x + 40 hex address is treated as "not launched yet".

/**
 * Contract address of $QSEQ on Robinhood Chain. "TBA" until the owner launches the token.
 * 13 Dec 2026: set by the owner; on chain name "Quant Security", symbol "QSEQ", 18 decimals, supply 1,000,000,000.
 */
const CA: string = "0x8db40d96596643b8666ac90b1ca97f24d0478172";

/**
 * True once the domain serves this site. While false, a production *.vercel.app host is served as is (kept out of search
 * with noindex) instead of redirecting to a domain that does not serve the site.
 * 10 Dec 2026: usequantsecurity.xyz was bought by the owner; DNS still answered NXDOMAIN, so false.
 * 11 Dec 2026: usequantsecurity.xyz serves this site from self-hosting (Coolify behind Cloudflare); /api/health answered 200
 * and the home page title is this project's, so true. www redirects to the apex in src/proxy.ts either way.
 */
export const DOMAIN_LIVE = true;

export const isAddress = (v: string): v is `0x${string}` => /^0x[0-9a-fA-F]{40}$/.test(v);

const NAME = "QuantSecurity";
const SHORT = "QuantSecurity";
const SLUG = "quantsecurity";
/** Shown upper case everywhere. The only place the ticker is written. Matches the on-chain symbol (QSEQ). */
const TICKER = "QSEQ";
const DOMAIN = "usequantsecurity.xyz";
/**
 * X account of the project (without @). Empty would hide every X link, twitter:site and JSON-LD sameAs.
 * 11 Dec 2026: the owner named https://x.com/quantsecurity_ (with the trailing underscore).
 */
const X_HANDLE: string = "quantsecurity_";

export const BRAND = {
  name: NAME,
  short: SHORT,
  slug: SLUG,
  ticker: TICKER,
  symbol: `$${TICKER}`,
  domain: DOMAIN,
  url: `https://${DOMAIN}`,
  /** Token name as the owner wrote it ("quantsecurity"), shown with the brand's capitals. */
  tokenName: "QuantSecurity",
  slogan: "How much of Robinhood Chain sits behind a public key anyone can already see?",
  tagline: "QuantSecurity counts it, address by address, and anyone can prove an exposure on chain.",
  category: "Public key exposure index for Robinhood Chain",
  chainName: "Robinhood Chain",
  description: `${NAME} is a public key exposure index for Robinhood Chain. An address only shows a hash of its public key until it signs a transaction; after that the full key can be read by anyone. ${NAME} snapshots which covered addresses holding ETH or official stock tokens have a visible key, is built to publish a daily Merkle root of every covered account to the QsecIndex contract, and lets anyone prove an exposure in the QsecExposureProof contract, which recovers the key from a raw signed transaction inside the EVM. "Quant" refers to post-quantum cryptography: a large quantum computer could one day derive a private key from a visible public key. Nobody knows when; this index only measures what is visible today.`,
  x: X_HANDLE ? `https://x.com/${X_HANDLE}` : "",
  hasX: X_HANDLE.length > 0,
  xHandle: X_HANDLE ? `@${X_HANDLE}` : "",
  /** Public source repository. Empty until the owner creates it: every repository link stays hidden. */
  github: "https://github.com/usequantsecurity/usequantsecurity", // public repository (MIT), named by the owner 11 Dec 2026
  ca: CA,
} as const;

/** True once BRAND.github points at an actual repository, not the bare host. */
export const hasGithub = /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(BRAND.github);

// Public endpoints are the default. An operator can point the site at a private RPC with ROBINHOOD_RPC_URL
// (server) / NEXT_PUBLIC_ROBINHOOD_RPC_URL (browser). Both are optional.
const PUBLIC_RPC = "https://rpc.mainnet.chain.robinhood.com";

export const CHAIN = {
  id: 4663,
  hex: "0x1237",
  name: "Robinhood Chain",
  nativeSymbol: "ETH",
  decimals: 18,
  publicRpc: PUBLIC_RPC,
  rpc: process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL || PUBLIC_RPC,
  /** Second public endpoint, used for reads only when the first one fails. */
  fallbackRpc: "https://robinhood-rpc.publicnode.com",
  /** Third read endpoint for server code (some networks intercept the official host). */
  spareRpc: "https://robinhood.drpc.org",
  explorer: "https://robinhoodchain.blockscout.com",
} as const;

/** wallet_addEthereumChain parameters, used when the wallet does not know the chain yet (error 4902). */
export function addChainParams() {
  return {
    chainId: CHAIN.hex,
    chainName: CHAIN.name,
    rpcUrls: [CHAIN.publicRpc],
    blockExplorerUrls: [CHAIN.explorer],
    nativeCurrency: { name: "Ether", symbol: CHAIN.nativeSymbol, decimals: CHAIN.decimals },
  };
}

/** RPC for server code: the private endpoint when set, else the public one. */
export function serverRpc() {
  return process.env.ROBINHOOD_RPC_URL || process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL || PUBLIC_RPC;
}

export const TOKEN = {
  get isLive() {
    return isAddress(BRAND.ca);
  },
  get explorerUrl() {
    return isAddress(BRAND.ca) ? explorerToken(BRAND.ca) : null;
  },
};

export function explorerAddress(address: string) {
  return `${CHAIN.explorer}/address/${address}`;
}
export function explorerToken(address: string) {
  return `${CHAIN.explorer}/token/${address}`;
}
export function explorerTx(hash: string) {
  return `${CHAIN.explorer}/tx/${hash}`;
}
export function explorerBlock(n: number | bigint) {
  return `${CHAIN.explorer}/block/${n}`;
}
export function shortAddress(address: string, head = 6, tail = 4) {
  if (address.length <= head + tail + 2) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

/** Chart links: DEXTools only. Robinhood Chain is listed there under the chain slug "robinhood". */
export const DEXTOOLS_CHAIN = "robinhood";
export function chartUrl(address: string): string | null {
  return isAddress(address) ? `https://www.dextools.io/app/en/${DEXTOOLS_CHAIN}/pair-explorer/${address.toLowerCase()}` : null;
}

/**
 * Where the token launches: TBA in public copy. Internal note: Pons on Robinhood Chain is the likely launchpad, as for the
 * owner's other launches. Before the CA is real, the buy button opens the launchpad home and says "At launch".
 * QuantSecurity never needs the token: the index, address checks and proofs are free.
 */
export const LAUNCHPAD = {
  name: "Pons",
  home: "https://ponsfamily.com/launchpad",
  tokenUrl: (address: string) => `https://ponsfamily.com/launchpad/${address.toLowerCase()}`,
} as const;

export function buyUrl(): string {
  return isAddress(BRAND.ca) ? LAUNCHPAD.tokenUrl(BRAND.ca) : LAUNCHPAD.home;
}
