#!/usr/bin/env node
// Local chain only: deploys QsecExposureProof and QsecIndex to an anvil node (started with --chain-id 4663) from anvil's first
// unlocked account, and prints the addresses, deploy block and gas as JSON. Refuses any RPC that is not on localhost.
//   node scripts/deploy-anvil.mjs http://127.0.0.1:4980
import { readFileSync } from "node:fs";

const url = process.argv[2] ?? "http://127.0.0.1:4980";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("local RPC only");
const art = JSON.parse(readFileSync(new URL("../src/lib/contracts/bytecode.json", import.meta.url)));
let id = 0;
const rpc = async (method, params = []) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }).then((x) => x.json());
  if (r.error) throw new Error(`${method}: ${r.error.message}`);
  return r.result;
};
const [from] = await rpc("eth_accounts");
const send = async (data, label) => {
  const hash = await rpc("eth_sendTransaction", [{ from, data, gas: "0x" + (8_000_000).toString(16) }]);
  for (let i = 0; i < 120; i++) {
    const r = await rpc("eth_getTransactionReceipt", [hash]);
    if (r) {
      if (r.status !== "0x1") throw new Error(`${label} reverted`);
      return { hash, address: r.contractAddress, block: Number(BigInt(r.blockNumber)), gas: Number(BigInt(r.gasUsed)) };
    }
    await new Promise((res) => setTimeout(res, 500));
  }
  throw new Error(`${label}: no receipt`);
};
const proof = await send(art.QsecExposureProof.creation, "QsecExposureProof");
const index = await send(art.QsecIndex.creation + proof.address.slice(2).toLowerCase().padStart(64, "0"), "QsecIndex");
console.log(JSON.stringify({ proof: proof.address, index: index.address, proofTx: proof.hash, indexTx: index.hash, deployBlock: proof.block, deployer: from, gas: { QsecExposureProof: proof.gas, QsecIndex: index.gas } }));
