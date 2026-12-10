/*
 * Snapshot Merkle tree, matching contracts/src/QsecMerkle.sol:
 *   leaf = keccak256(keccak256(abi.encode(address account, uint8 kind, uint64 nonce, uint256[] balances)))
 *   node = keccak256(abi.encode(min(a, b), max(a, b)))     (sorted pairs, so a proof is only the sibling list)
 * Layers are built over the leaves sorted by hash; an odd node is carried up unchanged.
 * Used by the publisher (build), the server (proof lookup) and the browser (recompute a root from a leaf + proof).
 */
import { encodeAbiParameters, keccak256, concat, type Hex } from "viem";

export const KIND = { NO_KEY_SEEN: 0, KEY_SEEN_NONCE: 1, KEY_PROVEN: 2, CONTRACT: 3 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];
export const KIND_LABEL: Record<number, string> = {
  0: "No key seen on Robinhood Chain",
  1: "Key exposed (signed a transaction here)",
  2: "Key proven on chain (QsecExposureProof)",
  3: "Contract (no key of its own)",
};

export type Leaf = { account: `0x${string}`; kind: number; nonce: number; balances: bigint[] };

const LEAF_TYPES = [
  { type: "address" },
  { type: "uint8" },
  { type: "uint64" },
  { type: "uint256[]" },
] as const;

export function leafHash(l: Leaf): Hex {
  const inner = keccak256(encodeAbiParameters(LEAF_TYPES, [l.account, l.kind, BigInt(l.nonce), l.balances]));
  return keccak256(inner);
}

export function hashPair(a: Hex, b: Hex): Hex {
  const [x, y] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return keccak256(concat([x, y]));
}

export type Tree = { root: Hex; layers: Hex[][] };

export function buildTree(leafHashes: Hex[]): Tree {
  if (leafHashes.length === 0) throw new Error("no leaves");
  const sorted = [...leafHashes].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0));
  const layers: Hex[][] = [sorted];
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1];
    const next: Hex[] = [];
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i]);
    layers.push(next);
  }
  return { root: layers[layers.length - 1][0], layers };
}

export function proofFor(tree: Tree, leaf: Hex): Hex[] {
  let idx = tree.layers[0].indexOf(leaf);
  if (idx < 0) throw new Error("leaf not in tree");
  const proof: Hex[] = [];
  for (let level = 0; level < tree.layers.length - 1; level++) {
    const layer = tree.layers[level];
    const sib = idx % 2 === 0 ? idx + 1 : idx - 1;
    if (sib < layer.length) proof.push(layer[sib]);
    idx = Math.floor(idx / 2);
  }
  return proof;
}

export function rootFromProof(leaf: Hex, proof: Hex[]): Hex {
  return proof.reduce<Hex>((h, p) => hashPair(h, p), leaf);
}
