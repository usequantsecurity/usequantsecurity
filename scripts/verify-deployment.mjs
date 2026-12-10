#!/usr/bin/env node
// Checks a deployment against this build, read-only:
//   1. the runtime code at each address equals the compiled runtime (src/lib/contracts/bytecode.json; no immutables);
//   2. QsecIndex.EXPOSURE() is the QsecExposureProof address;
//   3. the creation transactions (if given) carry the compiled creation code (+ constructor argument) and created those addresses;
//   4. for the newest Exposed event, provenAtBlock equals the Robinhood Chain block of the transaction that emitted it.
// Addresses default to src/config/contracts.ts (DEPLOYED). Overrides: --rpc URL --proof 0x.. --index 0x.. --proof-tx 0x.. --index-tx 0x..
// Exit code 0 = all checks pass, 1 = a mismatch, 2 = not deployed / not reachable.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const src = readFileSync(new URL("../src/config/contracts.ts", import.meta.url), "utf8");
const dep = src.slice(src.indexOf("const DEPLOYED"), src.indexOf("};", src.indexOf("const DEPLOYED")));
const field = (k) => (dep.match(new RegExp(`${k}: "(0x[0-9a-fA-F]*)"`)) ?? [])[1] ?? "";
const url = arg("--rpc") ?? "https://rpc.mainnet.chain.robinhood.com";
const proof = (arg("--proof") ?? field("proof")).toLowerCase();
const index = (arg("--index") ?? field("index")).toLowerCase();
const proofTx = arg("--proof-tx") ?? field("proofTx");
const indexTx = arg("--index-tx") ?? field("indexTx");
const art = JSON.parse(readFileSync(new URL("../src/lib/contracts/bytecode.json", import.meta.url)));
const isAddr = (a) => /^0x[0-9a-f]{40}$/.test(a);
if (!isAddr(proof) || !isAddr(index)) {
  console.log("not deployed yet: fill DEPLOYED in src/config/contracts.ts or pass --proof and --index");
  process.exit(2);
}
let id = 0;
const rpc = async (method, params = []) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }).then((x) => x.json());
  if (r.error) throw new Error(`${method}: ${r.error.message}`);
  return r.result;
};
let bad = 0;
const check = (ok, label) => {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}`);
  if (!ok) bad++;
};
const sha = (hex) => createHash("sha256").update(Buffer.from(hex.slice(2), "hex")).digest("hex");
try {
  const chainId = Number(BigInt(await rpc("eth_chainId")));
  console.log(`chain id ${chainId} via ${url}`);
  const pc = (await rpc("eth_getCode", [proof, "latest"])).toLowerCase();
  const ic = (await rpc("eth_getCode", [index, "latest"])).toLowerCase();
  check(pc === art.QsecExposureProof.runtime.toLowerCase(), `QsecExposureProof runtime at ${proof} equals the build (sha256 ${sha(pc).slice(0, 16)}…)`);
  // The build's QsecIndex runtime with the QsecExposureProof address written into its immutable slots.
  let expected = art.QsecIndex.runtime.toLowerCase().slice(2);
  for (const [start, length] of art.QsecIndex.immutables ?? []) expected = expected.slice(0, start * 2) + proof.slice(2).padStart(length * 2, "0") + expected.slice((start + length) * 2);
  check(ic === `0x${expected}`, `QsecIndex runtime at ${index} equals the build with EXPOSURE = ${proof} (sha256 ${sha(ic).slice(0, 16)}…)`);
  const ex = await rpc("eth_call", [{ to: index, data: "0x" + (await selector("EXPOSURE()")) }, "latest"]).catch(() => "0x");
  check(ex.length >= 66 && `0x${ex.slice(26)}`.toLowerCase() === proof, "QsecIndex.EXPOSURE() is the QsecExposureProof address");
  for (const [tx, creation, addr, label, argHex] of [
    [proofTx, art.QsecExposureProof.creation, proof, "QsecExposureProof", ""],
    [indexTx, art.QsecIndex.creation, index, "QsecIndex", proof.slice(2).padStart(64, "0")],
  ]) {
    if (!tx) {
      console.log(`skip creation transaction of ${label} (not given)`);
      continue;
    }
    const t = await rpc("eth_getTransactionByHash", [tx]);
    const r = await rpc("eth_getTransactionReceipt", [tx]);
    check(!!t && (t.input ?? t.data).toLowerCase() === (creation + argHex).toLowerCase(), `${label} creation transaction carries the compiled creation code (sha256 ${sha(creation).slice(0, 16)}…)`);
    check(!!r && (r.contractAddress ?? "").toLowerCase() === addr, `${label} creation transaction created ${addr}`);
  }
  const topic = "0x" + (await keccakHex("Exposed(address,bytes32,bytes32,bytes32,uint256,uint8,uint64,address)"));
  const head = Number(BigInt(await rpc("eth_blockNumber")));
  const logs = await rpc("eth_getLogs", [{ address: proof, topics: [topic], fromBlock: "0x" + Math.max(0, head - 5_000_000).toString(16), toBlock: "latest" }]).catch(() => []);
  if (logs.length) {
    const l = logs[logs.length - 1];
    const data = l.data.slice(2);
    const provenAt = Number(BigInt("0x" + data.slice(64 * 4, 64 * 5)));
    check(provenAt === Number(BigInt(l.blockNumber)), `newest Exposed event: provenAtBlock ${provenAt} equals its block ${Number(BigInt(l.blockNumber))}`);
  } else console.log("skip provenAtBlock check (no Exposed event in the last 5,000,000 blocks)");
} catch (e) {
  console.log(`not reachable: ${e.message}`);
  process.exit(2);
}
process.exit(bad ? 1 : 0);

async function keccakHex(sig) {
  const { keccak256, toBytes } = await import("viem");
  return keccak256(toBytes(sig)).slice(2);
}
async function selector(sig) {
  return (await keccakHex(sig)).slice(0, 8);
}
