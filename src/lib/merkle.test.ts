import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Hex } from "viem";
import { buildTree, leafHash, proofFor, rootFromProof } from "./merkle";

// Same fixture the Solidity tests verify on chain (QsecIndex.verifyLeaf), so both sides agree on the tree.
const fx = JSON.parse(fs.readFileSync(path.join(process.cwd(), "contracts/test/fixtures/merkle.json"), "utf8")) as {
  root: Hex;
  leaves: { account: `0x${string}`; kind: number; nonce: number; balances: string[]; leaf: Hex; proof: Hex[] }[];
};

test("leaf hashes, root and proofs match the fixture", () => {
  const hashes = fx.leaves.map((l) => leafHash({ account: l.account, kind: l.kind, nonce: l.nonce, balances: l.balances.map(BigInt) }));
  hashes.forEach((h, i) => assert.equal(h, fx.leaves[i].leaf));
  const tree = buildTree(hashes);
  assert.equal(tree.root, fx.root);
  for (const l of fx.leaves) {
    assert.deepEqual(proofFor(tree, l.leaf), l.proof);
    assert.equal(rootFromProof(l.leaf, l.proof), fx.root);
  }
});

test("a changed balance, kind or nonce no longer reaches the root", () => {
  const l = fx.leaves[0];
  const base = { account: l.account, kind: l.kind, nonce: l.nonce, balances: l.balances.map(BigInt) };
  for (const v of [{ ...base, kind: 1 }, { ...base, nonce: base.nonce + 1 }, { ...base, balances: [base.balances[0] + 1n, ...base.balances.slice(1)] }]) {
    assert.notEqual(rootFromProof(leafHash(v), l.proof), fx.root);
  }
});

test("one leaf is its own root", () => {
  const h = leafHash({ account: "0x00000000000000000000000000000000000000aa", kind: 0, nonce: 0, balances: [1n] });
  assert.equal(buildTree([h]).root, h);
  assert.deepEqual(proofFor(buildTree([h]), h), []);
});
