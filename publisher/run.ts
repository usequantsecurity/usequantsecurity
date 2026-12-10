/*
 * QuantSecurity publisher: one pass per call (cron once a day). Steps:
 *   1. pick the snapshot block B (head - 5) on Robinhood Chain;
 *   2. extend the Transfer log scan of the covered stock tokens forward to B and backwards into history (call budgets);
 *   3. candidates = scanned accounts + QsecExposureProof records + optional Blockscout PRO holder lists;
 *   4. read at B: ETH and token balances, code, nonce, proof records, supplies, Chainlink rounds; keep accounts holding a
 *      covered asset; classify; build the Merkle tree and the leaf file;
 *   5. write the leaf file (public/snapshots/<leavesHash>.json and, when configured, the kv-gateway), then send
 *      QsecIndex.publishSnapshot from the gas key (skipped with --dry or without QSEC_PUBLISHER_KEY_PATH).
 *
 * Environment (names only; values live on the owner's machine):
 *   QSEC_PUBLISHER_KEY_PATH   file with the publisher gas key (0x + 64 hex, mode 600). Without it the run is a dry run.
 *   QSEC_STATE_DIR            scan state + lock (default ~/.quantsecurity)
 *   QSEC_SNAPSHOT_DIR         where leaf files are written (default <repo>/public/snapshots)
 *   QSEC_SNAPSHOT_BASE_URL    public URL prefix of leaf files (default https://usequantsecurity.xyz/snapshots)
 *   QSEC_RPC_URL              optional RPC (default: official RPC through DNS-over-HTTPS)
 *   QSEC_INDEX / QSEC_PROOF   optional contract address overrides (default src/config/contracts.ts)
 *   QSEC_DEPLOY_BLOCK         first block of the proof log scan when the addresses are overridden
 *   QSEC_HISTORY_START        first block of the backwards scan (default 0)
 *   BLOCKSCOUT_API_KEY        optional extra candidate source
 *   KV_REST_API_URL + KV_REST_API_TOKEN  optional mirror of leaf files
 * Flags: --dry, --scan-only, --forward-calls N (default 3000), --backfill-calls N (default 2000)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encodeFunctionData, toEventSelector, getAddress, type Hex } from "viem";
import { SNAPSHOT_ASSETS } from "../src/config/assets";
import { CONTRACTS } from "../src/config/contracts";
import indexAbi from "../src/lib/contracts/index-abi.json";
import { hex, rpc } from "./chain";
import { loadState, saveState, scanForward, scanBackward, rpcReader } from "./scan";
import { readBalances, readCodeAndNonce, readProvenAt, readSupplies, readRounds } from "./reads";
import { buildSnapshot, type AccountRead, type AssetInfo, type CoverageSource } from "./snapshot";
import { proofAccounts, blockscoutCandidates } from "./sources";
import { accountFromKeyFile, sendTx } from "./send";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const num = (f: string, d: number) => {
  const i = args.indexOf(f);
  return i >= 0 ? Number(args[i + 1]) : d;
};
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

const isAddr = (v: string | undefined): v is `0x${string}` => !!v && /^0x[0-9a-fA-F]{40}$/.test(v);

async function main() {
  const stateDir = process.env.QSEC_STATE_DIR || path.join(os.homedir(), ".quantsecurity");
  const outDir = process.env.QSEC_SNAPSHOT_DIR || path.join(here, "..", "public", "snapshots");
  const baseUrl = (process.env.QSEC_SNAPSHOT_BASE_URL || "https://usequantsecurity.xyz/snapshots").replace(/\/$/, "");
  const index = isAddr(process.env.QSEC_INDEX) ? process.env.QSEC_INDEX : isAddr(CONTRACTS.index) ? (CONTRACTS.index as `0x${string}`) : null;
  const proof = isAddr(process.env.QSEC_PROOF) ? process.env.QSEC_PROOF : isAddr(CONTRACTS.proof) ? (CONTRACTS.proof as `0x${string}`) : null;
  const keyPath = process.env.QSEC_PUBLISHER_KEY_PATH;
  const dry = flag("--dry") || !keyPath || !index;
  fs.mkdirSync(stateDir, { recursive: true });

  // One pass at a time.
  const lock = path.join(stateDir, "publisher.lock");
  try {
    fs.mkdirSync(lock);
  } catch {
    const age = Date.now() - fs.statSync(lock).mtimeMs;
    if (age < 3 * 3600_000) {
      log("another pass is running (lock", lock, "), exiting");
      return;
    }
    log("removing a stale lock older than 3 h");
  }
  try {
    const chainId = Number(BigInt(await rpc<string>("eth_chainId")));
    if (chainId !== 4663 && !process.env.QSEC_RPC_URL?.startsWith("http://127.0.0.1")) throw new Error(`chain id ${chainId}, expected 4663`);
    const head = Number(BigInt(await rpc<string>("eth_blockNumber")));
    const B = head - 5;
    const tokens = SNAPSHOT_ASSETS.slice(1).map((a) => a.address);

    // 2. Transfer log scan.
    const stateFile = path.join(stateDir, `scan-${chainId}.json`);
    const historyStart = Number(process.env.QSEC_HISTORY_START ?? 0);
    const state = loadState(stateFile, B, historyStart);
    const reader = rpcReader(tokens);
    let windows = 0;
    const save = () => {
      if (++windows % 20 === 0) saveState(stateFile, state);
    };
    const f = await scanForward(state, reader, B, num("--forward-calls", 3000), save);
    saveState(stateFile, state);
    const b = await scanBackward(state, reader, num("--backfill-calls", 2000), save);
    saveState(stateFile, state);
    log(`scan: blocks ${state.fromBlock}–${state.toBlock}${state.complete ? " (history complete)" : ""}, ${Object.keys(state.accounts).length} accounts, ${f + b} calls`);
    if (state.toBlock < B) {
      log("forward scan did not reach the snapshot block within its budget; no snapshot this pass");
      return;
    }
    if (flag("--scan-only")) return;

    // 3. Candidates.
    const sources: CoverageSource[] = [
      { name: "Transfer logs of the covered stock tokens", ok: true, detail: `blocks ${state.fromBlock}–${state.toBlock}${state.complete ? ", full history" : ", history scan still in progress"}` },
    ];
    const exposedTopic = toEventSelector("Exposed(address,bytes32,bytes32,bytes32,uint256,uint8,uint64,address)");
    const deployBlock = Number(process.env.QSEC_DEPLOY_BLOCK ?? CONTRACTS.deployBlock);
    const p = await proofAccounts(proof, deployBlock, B, exposedTopic);
    sources.push(p.source);
    const bsc = await blockscoutCandidates(tokens);
    sources.push(bsc.source);
    const cand = new Set<string>([...Object.keys(state.accounts), ...p.accounts, ...bsc.accounts]);
    const candidates = [...cand].sort() as `0x${string}`[];
    log(`candidates: ${candidates.length}`);

    // 4. Reads at B.
    const blk = await rpc<{ hash: string; timestamp: string }>("eth_getBlockByNumber", [hex(B), false]);
    const t0 = Date.now();
    const balances = await readBalances(candidates, tokens, B, 60, 1);
    const holders = candidates.map((a, i) => ({ a, bal: balances[i] })).filter((x) => x.bal.some((v) => v > 0n));
    const codeNonce = await readCodeAndNonce(holders.map((h) => h.a), B);
    const provenAt = await readProvenAt(proof, holders.map((h) => h.a), B);
    const supplies = await readSupplies(tokens, B);
    const rounds = await readRounds(SNAPSHOT_ASSETS.map((a) => a.feed), B);
    log(`reads at ${B}: ${holders.length} holders of ${candidates.length} candidates in ${Math.round((Date.now() - t0) / 1000)} s`);

    const reads: AccountRead[] = holders.map((h, i) => ({ account: h.a, code: codeNonce[i].code, nonce: codeNonce[i].nonce, provenAt: provenAt[i], balances: h.bal }));
    const assets: AssetInfo[] = SNAPSHOT_ASSETS.map((a, i) => ({ symbol: a.symbol, address: a.address, decimals: a.decimals, feed: a.feed, ...rounds[i] }));
    const firstOut: Record<string, [number, string]> = {};
    for (const [k, v] of Object.entries(state.accounts)) if (v) firstOut[k] = v;
    let publisher = "0x0000000000000000000000000000000000000000";
    const account = keyPath && !flag("--dry") ? accountFromKeyFile(keyPath) : null;
    if (account) publisher = account.address.toLowerCase();
    const snap = buildSnapshot({
      chainId,
      index: index ?? "",
      proofContract: proof ?? "",
      publisher,
      snapshotBlock: B,
      blockHash: blk.hash,
      blockTime: Number(BigInt(blk.timestamp)),
      assets,
      supplies: ["0", ...supplies.map(String)],
      coverage: { candidates: candidates.length, sources, transferLogs: { fromBlock: state.fromBlock, toBlock: state.toBlock, historyStart: state.historyStart, complete: state.complete } },
      firstOut,
      reads,
    });

    // 5. Leaf file, then the transaction.
    fs.mkdirSync(outDir, { recursive: true });
    const name = `${snap.leavesHash}.json`;
    fs.writeFileSync(path.join(outDir, name), snap.bytes);
    await kvMirror(name, snap.bytes).catch((e) => log("kv mirror failed:", String(e)));
    log(`leaf file ${path.join(outDir, name)} (${snap.bytes.length} bytes), root ${snap.file.root}, ${snap.file.leaves.length} leaves`);

    const data = encodeFunctionData({
      abi: indexAbi,
      functionName: "publishSnapshot",
      args: [BigInt(B), snap.file.root, snap.leavesHash, snap.file.leaves.length, SNAPSHOT_ASSETS.map((a) => getAddress(a.address)), snap.totals, [0n, ...supplies], `${baseUrl}/${name}`],
    }) as Hex;
    if (dry || !account || !index) {
      log(`dry run: not sent (${!index ? "QsecIndex not deployed" : !keyPath ? "QSEC_PUBLISHER_KEY_PATH not set" : "--dry"}). Call data ${data.length / 2 - 1} bytes to ${index ?? "<QsecIndex>"}.`);
      fs.writeFileSync(path.join(stateDir, "last-calldata.txt"), data + "\n");
      return;
    }
    const sent = await sendTx(account, index, data, chainId);
    log(`publishSnapshot ${sent.status}: ${sent.hash} block ${sent.blockNumber} gas ${sent.gasUsed} (${sent.gasUsed * sent.effectiveGasPrice} wei)`);
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

async function kvMirror(name: string, bytes: Uint8Array) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  const prefix = process.env.STORE_KEY_PREFIX || "quantsecurity:";
  const r = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify([["SET", `${prefix}snap:${name}`, Buffer.from(bytes).toString("utf8")]]),
  });
  if (!r.ok) throw new Error(`kv ${r.status}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
