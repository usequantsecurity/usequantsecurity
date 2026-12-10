#!/usr/bin/env node
// Writes contracts/test/fixtures/txs.json: signed transactions of every supported type, produced by viem from a fixed
// test key (keccak256("quantsecurity forge fixture key"), never funded, used only by the tests), plus real Robinhood Chain
// transactions rebuilt from eth_getTransactionByHash. The forge tests check the contract recovers the same signer and
// public key as viem for each one.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { keccak256, toHex, recoverPublicKey, getAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { rpc } from "./rhrpc.mjs";
import { rawFromRpcTx, signingHash } from "../src/lib/txcodec.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "contracts", "test", "fixtures", "txs.json");

const pk = keccak256(toHex("quantsecurity forge fixture key"));
const acct = privateKeyToAccount(pk);
const to = "0x1111111111111111111111111111111111111111";
const base = { to, value: 12345n, nonce: 7, gas: 50000n, data: "0xdeadbeef" };

const unsigned = [
  { label: "legacy EIP-155 chain 4663", tx: { ...base, type: "legacy", gasPrice: 20000000n, chainId: 4663 } },
  { label: "legacy EIP-155 chain 1", tx: { ...base, type: "legacy", gasPrice: 1n, chainId: 1 } },
  { label: "legacy without chain id (pre EIP-155)", tx: { ...base, type: "legacy", gasPrice: 7n } },
  { label: "EIP-2930 access list", tx: { ...base, type: "eip2930", gasPrice: 9n, chainId: 4663, accessList: [{ address: to, storageKeys: [keccak256("0x01")] }] } },
  { label: "EIP-1559 chain 4663", tx: { ...base, type: "eip1559", maxFeePerGas: 30000000n, maxPriorityFeePerGas: 0n, chainId: 4663 } },
  { label: "EIP-1559 chain 42161, empty data, contract creation", tx: { type: "eip1559", nonce: 0, gas: 300000n, value: 0n, data: "0x6080", maxFeePerGas: 1n, maxPriorityFeePerGas: 1n, chainId: 42161 } },
  { label: "EIP-1559 long calldata (long list header)", tx: { ...base, data: toHex(new Uint8Array(300).fill(0xab)), type: "eip1559", maxFeePerGas: 2n, maxPriorityFeePerGas: 1n, chainId: 4663 } },
];

const vectors = [];
for (const u of unsigned) {
  const raw = await acct.signTransaction(u.tx);
  const h = signingHash(raw);
  vectors.push({ label: u.label, source: "viem", raw, hash: keccak256(raw), signer: acct.address, pubKey: "0x" + acct.publicKey.slice(4), digest: h.digest, chainId: h.chainId, txType: h.txType });
}
// EIP-7702: authorization signed by the same key.
{
  const authorization = await acct.signAuthorization({ contractAddress: to, chainId: 4663, nonce: 8 });
  const raw = await acct.signTransaction({ ...base, type: "eip7702", maxFeePerGas: 3n, maxPriorityFeePerGas: 1n, chainId: 4663, authorizationList: [authorization] });
  const h = signingHash(raw);
  vectors.push({ label: "EIP-7702 set code", source: "viem", raw, hash: keccak256(raw), signer: acct.address, pubKey: "0x" + acct.publicKey.slice(4), digest: h.digest, chainId: h.chainId, txType: h.txType });
}

// Real transactions from Robinhood Chain (rebuilt from RPC fields; the rebuilt bytes must hash to the real tx hash).
const head = Number(BigInt(await rpc("eth_blockNumber")));
const wanted = { "0x0": 2, "0x2": 3 };
for (let b = head; b > head - 400 && Object.values(wanted).some((n) => n > 0); b -= 7) {
  const blk = await rpc("eth_getBlockByNumber", ["0x" + b.toString(16), true]);
  for (const t of blk.transactions) {
    if (!wanted[t.type]) continue;
    const raw = rawFromRpcTx(t);
    if (keccak256(raw) !== t.hash) continue;
    const h = signingHash(raw);
    const pub = await recoverPublicKey({ hash: h.digest, signature: h.signature });
    vectors.push({ label: `Robinhood Chain block ${b} type ${t.type}`, source: "robinhood-chain", raw, hash: t.hash, signer: getAddress(t.from), pubKey: "0x" + pub.slice(4), digest: h.digest, chainId: h.chainId, txType: h.txType });
    wanted[t.type]--;
    break;
  }
}
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), vectors }, null, 1) + "\n");
console.log(`wrote ${vectors.length} vectors to ${out}`);
