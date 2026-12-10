import { test } from "node:test";
import assert from "node:assert/strict";
import { keccak256 } from "viem";
import { buildSnapshot, classify, recheckFile } from "./snapshot";
import { KIND } from "../src/lib/merkle";

const A = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as `0x${string}`;
const asset = (symbol: string, address: `0x${string}`) => ({ symbol, address, decimals: 18, feed: A(0xfeed), roundId: "1", answer: "100000000", feedDecimals: 8, updatedAt: 1 });

function input() {
  return {
    chainId: 4663,
    index: A(0x1),
    proofContract: A(0x2),
    publisher: A(0x3),
    snapshotBlock: 100,
    blockHash: `0x${"ab".repeat(32)}`,
    blockTime: 1_700_000_000,
    assets: [asset("ETH", A(0)), asset("NVDA", A(0x10))],
    supplies: ["0", "1000"],
    coverage: { candidates: 5, sources: [{ name: "test", ok: true, detail: "" }], transferLogs: { fromBlock: 1, toBlock: 100 } },
    firstOut: { [A(0xb)]: [50, `0x${"cd".repeat(32)}`] as [number, string], [A(0xdead)]: [1, "0x"] as [number, string] },
    reads: [
      { account: A(0xb), code: "0x", nonce: 3, provenAt: 0, balances: [5n, 10n] },
      { account: A(0xa), code: "0x", nonce: 0, provenAt: 0, balances: [7n, 0n] },
      { account: A(0xc), code: "0x6080", nonce: 1, provenAt: 0, balances: [0n, 20n] },
      { account: A(0xd), code: `0xef0100${"11".repeat(20)}`, nonce: 0, provenAt: 90, balances: [1n, 1n] },
      { account: A(0xe), code: "0x", nonce: 9, provenAt: 0, balances: [0n, 0n] },
    ],
  };
}

test("classes: contract, proven, nonce, none; a 7702 delegated account is not a contract", () => {
  assert.equal(classify({ code: "0x6080", nonce: 5, provenAt: 10 }), KIND.CONTRACT);
  assert.equal(classify({ code: `0xef0100${"11".repeat(20)}`, nonce: 0, provenAt: 9 }), KIND.KEY_PROVEN);
  assert.equal(classify({ code: `0xef0100${"11".repeat(20)}`, nonce: 2, provenAt: 0 }), KIND.KEY_SEEN_NONCE);
  assert.equal(classify({ code: "0x", nonce: 0, provenAt: 0 }), KIND.NO_KEY_SEEN);
});

test("leaves: only holders, sorted, totals per asset and class, file hash commits to the bytes", () => {
  const s = buildSnapshot(input());
  assert.deepEqual(s.file.leaves.map((l) => l[0]), [A(0xa), A(0xb), A(0xc), A(0xd)]);
  // ETH: no key 7, nonce 5, proven 1, contract 0. NVDA: nonce 10, proven 1, contract 20.
  assert.deepEqual(s.totals.map(Number), [7, 5, 1, 0, 0, 10, 1, 20]);
  assert.equal(s.leavesHash, keccak256(s.bytes));
  assert.deepEqual(Object.keys(s.file.firstOut), [A(0xb)]);
  const r = recheckFile(s.bytes);
  assert.equal(r.root, s.file.root);
  assert.equal(r.leavesHash, s.leavesHash);
  assert.deepEqual(r.totals, s.totals);
});

test("the same reads give the same bytes; any change gives a new hash", () => {
  const a = buildSnapshot(input());
  const b = buildSnapshot(input());
  assert.equal(a.leavesHash, b.leavesHash);
  const i = input();
  i.reads[0].balances[1] = 11n;
  assert.notEqual(buildSnapshot(i).leavesHash, a.leavesHash);
});

test("a snapshot with no holder is refused", () => {
  const i = input();
  i.reads = i.reads.map((r) => ({ ...r, balances: [0n, 0n] }));
  assert.throws(() => buildSnapshot(i));
});

test("the leaf file records which Transfer history was scanned and whether it is complete", () => {
  const i = input();
  const filling = { fromBlock: 1, toBlock: 100, historyStart: 0, complete: false };
  const done = { fromBlock: 0, toBlock: 100, historyStart: 0, complete: true };
  i.coverage = { ...i.coverage, transferLogs: filling };
  const s = buildSnapshot(i);
  const parsed = JSON.parse(new TextDecoder().decode(s.bytes)) as typeof s.file;
  assert.deepEqual(parsed.coverage.transferLogs, { fromBlock: 1, toBlock: 100, historyStart: 0, complete: false });
  i.coverage = { ...i.coverage, transferLogs: done };
  assert.notEqual(buildSnapshot(i).leavesHash, s.leavesHash);
});
