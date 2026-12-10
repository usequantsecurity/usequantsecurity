/*
 * Prepares exposure proofs from real Robinhood Chain transactions (owner tool; the builder never sends them):
 *   npx tsx publisher/proofs.ts [--count 20] [--send]
 * Walks back from the head, keeps signed user transactions of each supported type (legacy, 0x01, 0x02, 0x04) from distinct
 * senders, rebuilds their raw bytes (keccak256 checked against the hash), recovers the key locally and asks
 * QsecExposureProof.checkProof through eth_call (the deployed contract, or its compiled code through a state override before
 * deployment). Prints one line per transaction with the answer and writes the call data to <state dir>/proofs.json.
 * --send submits each "new" one from QSEC_PUBLISHER_KEY_PATH (gas only).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { decodeFunctionResult, encodeFunctionData, keccak256, type Hex } from "viem";
import { CONTRACTS, OVERRIDE_ADDRESS } from "../src/config/contracts";
import proofAbi from "../src/lib/contracts/proof-abi.json";
import bytecode from "../src/lib/contracts/bytecode.json";
import { rawFromRpcTx, recoverFromRaw, SUPPORTED_TYPES, type RpcTx } from "../src/lib/txcodec";
import { hex, rpc } from "./chain";
import { accountFromKeyFile, sendTx } from "./send";

const args = process.argv.slice(2);
const count = Number(args[args.indexOf("--count") + 1] || 20) || 20;
const send = args.includes("--send");
const proof = (process.env.QSEC_PROOF || CONTRACTS.proof) as string;
const live = /^0x[0-9a-fA-F]{40}$/.test(proof);
const STATUS = ["new", "adds a proof", "tx already used", "key mismatch"];
const head = Number(BigInt(await rpc<string>("eth_blockNumber")));
const picked: { hash: string; from: string; type: string; raw: Hex; pubKey: Hex }[] = [];
const seen = new Set<string>();
const perType: Record<string, number> = {};
for (let n = head; n > head - 4000 && picked.length < count; n--) {
  const b = await rpc<{ transactions: RpcTx[] } | null>("eth_getBlockByNumber", [hex(n), true]);
  for (const t of b?.transactions ?? []) {
    if (!(SUPPORTED_TYPES as readonly string[]).includes(t.type) || seen.has(t.from.toLowerCase())) continue;
    if ((perType[t.type] ?? 0) >= Math.ceil(count / 2)) continue;
    const raw = rawFromRpcTx(t);
    if (keccak256(raw).toLowerCase() !== t.hash.toLowerCase()) continue;
    const k = await recoverFromRaw(raw);
    if (k.address.toLowerCase() !== t.from.toLowerCase()) continue;
    seen.add(t.from.toLowerCase());
    perType[t.type] = (perType[t.type] ?? 0) + 1;
    picked.push({ hash: t.hash, from: t.from.toLowerCase(), type: t.type, raw, pubKey: k.pubKey });
    if (picked.length >= count) break;
  }
}
const out = [];
for (const p of picked) {
  const data = encodeFunctionData({ abi: proofAbi, functionName: "checkProof", args: [p.raw, p.pubKey] });
  const params: unknown[] = [{ to: live ? proof : OVERRIDE_ADDRESS, data }, "latest"];
  if (!live) params.push({ [OVERRIDE_ADDRESS]: { code: (bytecode as { QsecExposureProof: { runtime: string } }).QsecExposureProof.runtime } });
  const res = await rpc<Hex>("eth_call", params);
  const [signer, , chainIdTx, txType, status] = decodeFunctionResult({ abi: proofAbi, functionName: "checkProof", data: res }) as readonly [string, string, bigint, number, number];
  const submit = encodeFunctionData({ abi: proofAbi, functionName: "submitProof", args: [p.raw, p.pubKey] });
  console.log(`${p.hash} type ${p.type} signer ${signer.toLowerCase() === p.from ? "= sender" : "!= sender"} chain ${chainIdTx} ${STATUS[status]} (${(submit.length - 2) / 2} B call data)`);
  out.push({ ...p, chainIdTx: Number(chainIdTx), txType, status, submitProofCalldata: submit });
}
const dir = process.env.QSEC_STATE_DIR || path.join(os.homedir(), ".quantsecurity");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "proofs.json"), JSON.stringify(out, null, 1));
console.log(`${out.length} transactions (${Object.entries(perType).map(([t, n]) => `${t}: ${n}`).join(", ")}); call data in ${path.join(dir, "proofs.json")}${live ? "" : " (contract not deployed: answers came from its compiled code)"}`);
if (send) {
  if (!live) throw new Error("QsecExposureProof is not deployed");
  const key = process.env.QSEC_PUBLISHER_KEY_PATH;
  if (!key) throw new Error("QSEC_PUBLISHER_KEY_PATH not set");
  const acct = accountFromKeyFile(key);
  for (const o of out.filter((x) => x.status === 0)) {
    const s = await sendTx(acct, proof as `0x${string}`, o.submitProofCalldata);
    console.log(`submitProof ${o.hash}: ${s.status} ${s.hash} gas ${s.gasUsed}`);
  }
}
