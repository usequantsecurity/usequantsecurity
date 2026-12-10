import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { keccak256, type Hex } from "viem";
import { buildTree, leafHash, proofFor, type Leaf, type Tree } from "@/lib/merkle";
import { getStore } from "@/lib/server/store";

/*
 * Snapshot leaf files. The publisher writes public/snapshots/<leavesHash>.json (committed with the site and the public
 * repository) and, when configured, a mirror in the kv-gateway under snap:<leavesHash>.json. A file is used only when its
 * keccak256 equals the leavesHash the snapshot recorded on chain, so neither place can change what a snapshot says.
 */

export type LeafFile = {
  format: string;
  chainId: number;
  snapshotBlock: number;
  blockTime: number;
  blockHash: string;
  publisher: string;
  assets: { symbol: string; address: string; decimals: number; feed: string; roundId: string; answer: string; feedDecimals: number; updatedAt: number }[];
  supplies: string[];
  totals: string[];
  coverage: { candidates: number; sources: { name: string; ok: boolean; detail: string }[]; transferLogs: { fromBlock: number; toBlock: number; historyStart?: number; complete?: boolean } | null };
  root: string;
  leaves: [string, number, number, string[]][];
  firstOut: Record<string, [number, string]>;
};

type Loaded = { file: LeafFile; tree: Tree; byAccount: Map<string, { leaf: Leaf; hash: Hex }>; bytes: number };
const cache = new Map<string, Loaded>();

const HASH = /^0x[0-9a-f]{64}$/;

async function readBytes(leavesHash: string): Promise<Uint8Array | null> {
  const name = `${leavesHash}.json`;
  try {
    return new Uint8Array(await fs.readFile(path.join(process.cwd(), "public", "snapshots", name)));
  } catch {
    // not bundled with this deployment
  }
  const store = getStore();
  if (store) {
    const v = await store.get(`snap:${name}`).catch(() => null);
    if (v) return new TextEncoder().encode(v);
  }
  return null;
}

export type LeafFileState = { status: "ok"; loaded: Loaded } | { status: "missing" } | { status: "mismatch"; got: string };

export async function loadLeafFile(leavesHash: string): Promise<LeafFileState> {
  const h = leavesHash.toLowerCase();
  if (!HASH.test(h)) return { status: "missing" };
  const hit = cache.get(h);
  if (hit) return { status: "ok", loaded: hit };
  const bytes = await readBytes(h);
  if (!bytes) return { status: "missing" };
  const got = keccak256(bytes);
  if (got !== h) return { status: "mismatch", got };
  const file = JSON.parse(new TextDecoder().decode(bytes)) as LeafFile;
  const byAccount = new Map<string, { leaf: Leaf; hash: Hex }>();
  const hashes: Hex[] = [];
  for (const [account, kind, nonce, bal] of file.leaves) {
    const leaf: Leaf = { account: account as `0x${string}`, kind, nonce, balances: bal.map((b) => BigInt(b)) };
    const lh = leafHash(leaf);
    byAccount.set(account.toLowerCase(), { leaf, hash: lh });
    hashes.push(lh);
  }
  const tree = buildTree(hashes);
  const loaded = { file, tree, byAccount, bytes: bytes.length };
  if (cache.size > 8) cache.delete(cache.keys().next().value as string);
  cache.set(h, loaded);
  return { status: "ok", loaded };
}

export function leafProof(loaded: Loaded, account: string) {
  const hit = loaded.byAccount.get(account.toLowerCase());
  if (!hit) return null;
  return { leaf: hit.leaf, leafHash: hit.hash, proof: proofFor(loaded.tree, hit.hash), firstOut: loaded.file.firstOut[account.toLowerCase()] ?? null };
}
