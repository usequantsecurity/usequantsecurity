#!/usr/bin/env node
// Reads every address the site and the publisher use from Robinhood Chain (4663) and prints what the chain says:
// code size, codehash, ERC-1967 beacon slot, symbol, name, decimals, totalSupply for the stock tokens; description,
// decimals and latest round for the Chainlink feeds; Multicall3 and ArbSys. Output goes to stdout (saved by hand into
// referensi/onchain-check-<ddmm>.txt).
import { keccak256 } from "viem";
import { rpc } from "./rhrpc.mjs";
import { ASSETS, ETH_USD_FEED, MULTICALL3, BEACON, PROXY_CODEHASH } from "../src/config/assets.ts";

const call = (to, data, block = "latest") => rpc("eth_call", [{ to, data }, block]);
const str = (hex) => {
  const b = Buffer.from(hex.slice(2), "hex");
  if (b.length < 64) return "";
  const len = Number(BigInt("0x" + b.subarray(32, 64).toString("hex")));
  return b.subarray(64, 64 + len).toString("utf8");
};
const BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";
const head = BigInt(await rpc("eth_blockNumber"));
const blk = await rpc("eth_getBlockByNumber", ["0x" + head.toString(16), false]);
console.log(`Robinhood Chain head ${head} at ${new Date(Number(blk.timestamp) * 1000).toISOString()} (chainId ${BigInt(await rpc("eth_chainId"))})`);
let ok = true;
for (const a of ASSETS) {
  const code = await rpc("eth_getCode", [a.token, "latest"]);
  const codehash = keccak256(code);
  const slot = await rpc("eth_getStorageAt", [a.token, BEACON_SLOT, "latest"]);
  const beacon = "0x" + slot.slice(-40);
  const symbol = str(await call(a.token, "0x95d89b41"));
  const name = str(await call(a.token, "0x06fdde03"));
  const decimals = Number(BigInt(await call(a.token, "0x313ce567")));
  const supply = BigInt(await call(a.token, "0x18160ddd"));
  const desc = str(await call(a.feed, "0x7284e416"));
  const fdec = Number(BigInt(await call(a.feed, "0x313ce567")));
  const round = await call(a.feed, "0xfeaf968c");
  const answer = BigInt("0x" + round.slice(66, 130));
  const updated = Number(BigInt("0x" + round.slice(194, 258)));
  const good = codehash === PROXY_CODEHASH && beacon.toLowerCase() === BEACON.toLowerCase() && symbol === a.symbol && name.endsWith("• Robinhood Token") && supply > 0n && desc === a.feedDescription && fdec === 8;
  ok &&= good;
  console.log(`${good ? "OK " : "BAD"} ${a.symbol.padEnd(5)} token ${a.token} codehash ${codehash.slice(0, 12)}… beacon ${beacon} name "${name}" decimals ${decimals} supply ${supply} | feed ${a.feed} "${desc}" dec ${fdec} answer ${answer} updated ${new Date(updated * 1000).toISOString()}`);
}
const ed = str(await call(ETH_USD_FEED, "0x7284e416"));
console.log(`${ed === "ETH / USD" ? "OK " : "BAD"} ETH/USD feed ${ETH_USD_FEED} "${ed}"`);
const mc = await rpc("eth_getCode", [MULTICALL3, "latest"]);
console.log(`${mc.length > 2 ? "OK " : "BAD"} Multicall3 ${MULTICALL3} code ${(mc.length - 2) / 2} bytes`);
const arb = await call("0x0000000000000000000000000000000000000064", "0xa3b1b31d");
console.log(`ArbSys arbBlockNumber() = ${BigInt(arb)} (eth_blockNumber ${head})`);
process.exit(ok ? 0 : 1);
