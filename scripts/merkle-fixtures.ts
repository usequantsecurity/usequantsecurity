// Writes contracts/test/fixtures/merkle.json from the TypeScript tree builder (src/lib/merkle.ts), so the forge tests
// check that QsecMerkle/QsecIndex accept exactly the roots and proofs the publisher and the browser compute.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildTree, leafHash, proofFor, type Leaf } from "../src/lib/merkle";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "contracts", "test", "fixtures", "merkle.json");
const a = (n: number) => (`0x${n.toString(16).padStart(40, "0")}`) as `0x${string}`;
const leaves: Leaf[] = [
  { account: a(0xa1), kind: 0, nonce: 0, balances: [10n ** 18n, 0n, 5n] },
  { account: a(0xa2), kind: 1, nonce: 3, balances: [0n, 7n, 0n] },
  { account: a(0xa3), kind: 2, nonce: 0, balances: [1n, 1n, 1n] },
  { account: a(0xa4), kind: 3, nonce: 1, balances: [123456789n, 0n, 0n] },
  { account: a(0xa5), kind: 0, nonce: 0, balances: [0n, 0n, 2n ** 200n] },
  { account: a(0xa6), kind: 1, nonce: 99, balances: [4n, 4n, 4n] },
  { account: a(0xa7), kind: 0, nonce: 0, balances: [0n, 1n, 0n] },
];
const hashes = leaves.map(leafHash);
const tree = buildTree(hashes);
const data = {
  root: tree.root,
  leaves: leaves.map((l, i) => ({
    account: l.account,
    kind: l.kind,
    nonce: l.nonce,
    balances: l.balances.map((b) => b.toString()),
    leaf: hashes[i],
    proof: proofFor(tree, hashes[i]),
  })),
};
fs.writeFileSync(out, JSON.stringify(data, null, 1) + "\n");
console.log("root", tree.root);
