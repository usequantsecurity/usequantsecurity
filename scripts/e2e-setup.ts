/*
 * Local end-to-end helper (anvil fork of Robinhood Chain, chain id 4663 only; refuses any other RPC).
 *   prepare <rpc> <proof> <stateDir>   new random publisher key file (mode 600, funded by anvil_setBalance) and a new random
 *                                       account X with ETH and nonce 0; X signs a transaction for chain id 1 that is never
 *                                       broadcast, and anvil's first unlocked account submits it to QsecExposureProof.
 *   wrong <rpc> <index> <stateDir> <honestLeafFile> <snapshotDir>
 *                                       TEAM TEST: republishes the honest snapshot one block later with X's leaf changed to
 *                                       "no key seen", so the challenge path can be exercised. Never used on mainnet.
 * Prints JSON.
 */
import fs from "node:fs";
import path from "node:path";
import { encodeFunctionData, getAddress, keccak256, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import indexAbi from "../src/lib/contracts/index-abi.json";
import proofAbi from "../src/lib/contracts/proof-abi.json";
import { recoverFromRaw } from "../src/lib/txcodec";
import { buildSnapshot, type AccountRead, type SnapshotFile } from "../publisher/snapshot";

const [cmd, url] = process.argv.slice(2);
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url ?? "")) throw new Error("local RPC only");
let id = 0;
async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const r = (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }).then((x) => x.json())) as { result: T; error?: { message: string } };
  if (r.error) throw new Error(`${method}: ${r.error.message}`);
  return r.result;
}
async function receipt(hash: string) {
  for (let i = 0; i < 120; i++) {
    const r = await rpc<{ status: string; blockNumber: string; gasUsed: string } | null>("eth_getTransactionReceipt", [hash]);
    if (r) return r;
    await new Promise((res) => setTimeout(res, 400));
  }
  throw new Error("no receipt");
}

if ((await rpc<string>("eth_chainId")) !== "0x1237") throw new Error("not chain id 4663");

if (cmd === "prepare") {
  const [, , proof, stateDir] = process.argv.slice(2);
  fs.mkdirSync(stateDir, { recursive: true });
  const pubKey = generatePrivateKey();
  const keyFile = path.join(stateDir, "publisher.key");
  fs.writeFileSync(keyFile, `${pubKey}\n`, { mode: 0o600 });
  const publisher = privateKeyToAccount(pubKey).address;
  await rpc("anvil_setBalance", [publisher, "0x16345785d8a0000"]); // 0.1 ETH
  const x = privateKeyToAccount(generatePrivateKey());
  await rpc("anvil_setBalance", [x.address, "0x6f05b59d3b20000"]); // 0.5 ETH, nonce stays 0
  const signed = await x.signTransaction({ type: "eip1559", chainId: 1, nonce: 0, to: "0x000000000000000000000000000000000000dEaD", value: 0n, gas: 21000n, maxFeePerGas: 1_000_000_000n, maxPriorityFeePerGas: 1n });
  const k = await recoverFromRaw(signed);
  const [from] = await rpc<string[]>("eth_accounts");
  const data = encodeFunctionData({ abi: proofAbi, functionName: "submitProof", args: [signed, k.pubKey] });
  const tx = await rpc<string>("eth_sendTransaction", [{ from, to: proof, data, gas: "0x" + (1_000_000).toString(16) }]);
  const r = await receipt(tx);
  if (r.status !== "0x1") throw new Error("submitProof reverted");
  await rpc("anvil_mine", ["0x10"]);
  console.log(JSON.stringify({ publisher: publisher.toLowerCase(), keyFile, x: x.address.toLowerCase(), proofTx: tx, provenAt: Number(BigInt(r.blockNumber)), proofGas: Number(BigInt(r.gasUsed)), signedTxHash: keccak256(signed) }));
} else if (cmd === "wrong") {
  const [, , index, stateDir, honest, snapDir] = process.argv.slice(2);
  const x = JSON.parse(fs.readFileSync(path.join(stateDir, "prepare.json"), "utf8")).x as string;
  const file = JSON.parse(fs.readFileSync(honest, "utf8")) as SnapshotFile;
  const reads: AccountRead[] = file.leaves.map(([account, kind, nonce, bal]) => ({
    account: account as `0x${string}`,
    code: kind === 3 ? "0x60" : "0x",
    nonce: account === x ? 0 : kind === 1 ? nonce : nonce,
    provenAt: account === x ? 0 : kind === 2 ? 1 : 0,
    balances: bal.map(BigInt),
  }));
  const head = Number(BigInt(await rpc<string>("eth_blockNumber")));
  const snap = buildSnapshot({
    chainId: 4663,
    index,
    proofContract: file.proofContract,
    publisher: file.publisher,
    snapshotBlock: head - 1,
    blockHash: file.blockHash,
    blockTime: file.blockTime,
    assets: file.assets,
    supplies: file.supplies,
    coverage: { ...file.coverage, sources: [...file.coverage.sources, { name: "TEAM TEST: leaf of one proven account changed to no key seen, to exercise challenge()", ok: true, detail: x }] },
    firstOut: file.firstOut,
    reads,
  });
  const name = `${snap.leavesHash}.json`;
  fs.writeFileSync(path.join(snapDir, name), snap.bytes);
  const pk = fs.readFileSync(path.join(stateDir, "publisher.key"), "utf8").trim() as Hex;
  const acct = privateKeyToAccount(pk);
  const data = encodeFunctionData({
    abi: indexAbi,
    functionName: "publishSnapshot",
    args: [BigInt(head - 1), snap.file.root, snap.leavesHash, snap.file.leaves.length, file.assets.map((a) => getAddress(a.address)), snap.totals, file.supplies.map(BigInt), `http://localhost/snapshots/${name}`],
  });
  const nonce = await rpc<string>("eth_getTransactionCount", [acct.address, "latest"]);
  const signed = await acct.signTransaction({ type: "eip1559", chainId: 4663, nonce: Number(BigInt(nonce)), to: index as `0x${string}`, data, gas: 3_000_000n, maxFeePerGas: 5_000_000_000n, maxPriorityFeePerGas: 0n });
  const tx = await rpc<string>("eth_sendRawTransaction", [signed]);
  const r = await receipt(tx);
  if (r.status !== "0x1") throw new Error("publishSnapshot reverted");
  await rpc("anvil_mine", ["0x4"]);
  console.log(JSON.stringify({ wrongSnapshotTx: tx, leavesHash: snap.leavesHash, file: name, gas: Number(BigInt(r.gasUsed)) }));
} else throw new Error("usage: prepare|wrong");
