import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeFunctionData, type Hex } from "viem";
import { PROOF_ABI } from "./abi";
import { MAX_BODY, MAX_CALL_DATA, pickProveTx, proofCallHexLength, proofFitsRelay } from "./relaylimits";
import { checkBatch, readTargets } from "./relay";
import { CONTRACTS } from "@/config/contracts";

const raw = (bytes: number) => `0x02${"ab".repeat(Math.max(0, bytes - 1))}` as Hex;
const PUB = `0x04${"11".repeat(64)}` as Hex;

test("proofCallHexLength equals the real checkProof encoding", () => {
  for (const n of [1, 31, 32, 33, 110, 4_000, 24_000, 40_000]) {
    const data = encodeFunctionData({ abi: PROOF_ABI, functionName: "checkProof", args: [raw(n), PUB] });
    assert.equal(proofCallHexLength(raw(n)), data.length, `raw of ${n} bytes`);
  }
});

test("a call that fits the call data limit also fits the body limit", () => {
  // JSON wrapper of one eth_call is well under 1,000 characters, so MAX_CALL_DATA is the binding limit.
  assert.ok(MAX_CALL_DATA + 1_000 < MAX_BODY);
});

test("a large transaction (deployment-sized, the 413 seen on a second Prove click) does not fit and the relay refuses it", () => {
  const big = raw(45_000);
  assert.equal(proofFitsRelay(big), false);
  const data = encodeFunctionData({ abi: PROOF_ABI, functionName: "checkProof", args: [big, PUB] });
  assert.ok(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: CONTRACTS.proof, data }, "latest"] }).length > MAX_BODY);
  assert.ok(proofFitsRelay(raw(500)));
  // What fits by proofFitsRelay is accepted by the relay's own check.
  let n = 1;
  while (proofFitsRelay(raw(n + 1000))) n += 1000;
  const fitting = encodeFunctionData({ abi: PROOF_ABI, functionName: "checkProof", args: [raw(n), PUB] });
  const out = checkBatch([{ method: "eth_call", params: [{ to: CONTRACTS.proof, data: fitting }, "latest"] }], new Set([...readTargets(), CONTRACTS.proof.toLowerCase()]));
  assert.ok("units" in out, JSON.stringify(out));
});

test("pickProveTx rotates among transactions that fit and skips large ones", () => {
  const small = [{ raw: raw(200), id: "a" }, { raw: raw(300), id: "b" }];
  const big = { raw: raw(45_000), id: "big" };
  const seen = new Set<string>();
  for (let t = 0; t < 40_000; t += 4_000) seen.add(pickProveTx([small[0], big, small[1]], t)!.id);
  assert.deepEqual([...seen].sort(), ["a", "b"]);
  // Only large ones found: still returns one (the browser then asks the chain's RPC directly).
  assert.equal(pickProveTx([big], 0)!.id, "big");
  assert.equal(pickProveTx([], 0), null);
});
