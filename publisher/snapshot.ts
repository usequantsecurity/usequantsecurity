/*
 * Pure snapshot logic: classification, per-asset totals, the leaf file and its hash. No I/O here, so the rules are tested
 * without a chain (snapshot.test.ts) and anyone can rebuild a root from a published leaf file with the same code.
 */
import { keccak256, toBytes, type Hex } from "viem";
import { buildTree, leafHash, KIND, type Leaf } from "../src/lib/merkle";

export const FORMAT = "quantsecurity-snapshot-1";

/** EIP-7702 delegated EOAs carry code 0xef0100 || address: still an externally owned account with a key. */
export const isDelegation = (code: string) => /^0xef0100[0-9a-fA-F]{40}$/.test(code);

export type AccountRead = {
  account: `0x${string}`;
  code: string;
  nonce: number;
  /** QsecExposureProof.provenAtBlock(account) read at the snapshot block (0 = no record by then). */
  provenAt: number;
  balances: bigint[];
};

export function classify(r: Pick<AccountRead, "code" | "nonce" | "provenAt">): number {
  const hasCode = r.code !== "0x" && r.code !== "" && !isDelegation(r.code);
  if (hasCode) return KIND.CONTRACT;
  if (r.provenAt > 0) return KIND.KEY_PROVEN;
  if (r.nonce > 0) return KIND.KEY_SEEN_NONCE;
  return KIND.NO_KEY_SEEN;
}

export const KINDS = 4;

/** totals[i * 4 + kind] = sum over leaves of `kind` of balance i. */
export function totalsOf(leaves: Leaf[], assetCount: number): bigint[] {
  const t = Array.from({ length: assetCount * KINDS }, () => 0n);
  for (const l of leaves) {
    if (l.balances.length !== assetCount) throw new Error(`leaf ${l.account} has ${l.balances.length} balances, expected ${assetCount}`);
    for (let i = 0; i < assetCount; i++) t[i * KINDS + l.kind] += l.balances[i];
  }
  return t;
}

export type AssetInfo = {
  symbol: string;
  address: `0x${string}`;
  decimals: number;
  feed: `0x${string}`;
  /** Chainlink latestRoundData() read at the snapshot block. */
  roundId: string;
  answer: string;
  feedDecimals: number;
  updatedAt: number;
};

export type CoverageSource = { name: string; ok: boolean; detail: string };

export type SnapshotFile = {
  format: typeof FORMAT;
  chainId: number;
  index: string;
  proofContract: string;
  publisher: string;
  snapshotBlock: number;
  blockHash: string;
  blockTime: number;
  assets: AssetInfo[];
  /** totalSupply() of each asset at the snapshot block, decimal strings; "0" = not known (ETH). */
  supplies: string[];
  /** totals[i * 4 + kind], decimal strings. */
  totals: string[];
  coverage: {
    candidates: number;
    sources: CoverageSource[];
    /** Blocks of the Transfer log scan behind the candidates; complete = the backwards scan reached historyStart. */
    transferLogs: { fromBlock: number; toBlock: number; historyStart?: number; complete?: boolean } | null;
  };
  root: Hex;
  /** [account, kind, nonce, balances[]] sorted by account. Only accounts holding a non-zero balance of a covered asset. */
  leaves: [string, number, number, string[]][];
  /** Earliest Transfer out of the account found in the scanned logs: [block, txHash]. A lead to a signed transaction, not proof. */
  firstOut: Record<string, [number, string]>;
};

export function toLeaf(r: AccountRead): Leaf {
  return { account: r.account, kind: classify(r), nonce: r.nonce, balances: r.balances };
}

export function buildSnapshot(input: Omit<SnapshotFile, "format" | "root" | "leaves" | "totals"> & { reads: AccountRead[] }): {
  file: SnapshotFile;
  bytes: Uint8Array;
  leavesHash: Hex;
  totals: bigint[];
} {
  const leaves = input.reads
    .filter((r) => r.balances.some((b) => b > 0n))
    .map(toLeaf)
    .sort((a, b) => (a.account.toLowerCase() < b.account.toLowerCase() ? -1 : 1));
  if (leaves.length === 0) throw new Error("no account holds a covered asset");
  const tree = buildTree(leaves.map(leafHash));
  const totals = totalsOf(leaves, input.assets.length);
  const keep = new Set(leaves.map((l) => l.account.toLowerCase()));
  const firstOut: Record<string, [number, string]> = {};
  for (const k of Object.keys(input.firstOut).sort()) if (keep.has(k.toLowerCase())) firstOut[k.toLowerCase()] = input.firstOut[k];
  // Fixed key order: the bytes below are what the leaves hash commits to.
  const file: SnapshotFile = {
    format: FORMAT,
    chainId: input.chainId,
    index: input.index,
    proofContract: input.proofContract,
    publisher: input.publisher,
    snapshotBlock: input.snapshotBlock,
    blockHash: input.blockHash,
    blockTime: input.blockTime,
    assets: input.assets,
    supplies: input.supplies,
    totals: totals.map(String),
    coverage: input.coverage,
    root: tree.root,
    leaves: leaves.map((l) => [l.account.toLowerCase(), l.kind, l.nonce, l.balances.map(String)]),
    firstOut,
  };
  const bytes = toBytes(JSON.stringify(file));
  return { file, bytes, leavesHash: keccak256(bytes), totals };
}

/** Parses a published leaf file and recomputes everything the chain holds a commitment to. */
export function recheckFile(bytes: Uint8Array): { file: SnapshotFile; leavesHash: Hex; root: Hex; totals: bigint[]; leaves: Leaf[] } {
  const file = JSON.parse(new TextDecoder().decode(bytes)) as SnapshotFile;
  if (file.format !== FORMAT) throw new Error(`unknown format ${String(file.format)}`);
  const leaves: Leaf[] = file.leaves.map(([account, kind, nonce, bal]) => ({ account: account as `0x${string}`, kind, nonce, balances: bal.map((b) => BigInt(b)) }));
  const root = buildTree(leaves.map(leafHash)).root;
  return { file, leavesHash: keccak256(bytes), root, totals: totalsOf(leaves, file.assets.length), leaves };
}
