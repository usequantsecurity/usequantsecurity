/*
 * Rebuilds a published snapshot from its leaf file and checks it against what QsecIndex recorded:
 *   npm run publisher:rebuild -- <snapshot id> [leaf file path or URL]
 * 1. reads the SnapshotPublished event of <id> (root, leaf file hash, totals, uri);
 * 2. loads the leaf file (path given, or public/snapshots/<hash>.json, or the uri) and checks keccak256(bytes) == hash;
 * 3. recomputes every leaf, the Merkle root and the totals and compares them with the event;
 * 4. with --spot N (and an archive RPC in QSEC_RPC_URL), re-reads N random accounts at the snapshot block.
 * Exit 0 = everything matches, 1 = a mismatch, 2 = not found.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeEventLog, encodeFunctionData, parseAbi, toEventSelector, type Hex } from "viem";
import { CONTRACTS } from "../src/config/contracts";
import indexAbi from "../src/lib/contracts/index-abi.json";
import { hex, rpc } from "./chain";
import { recheckFile } from "./snapshot";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const id = Number(args[0]);
const index = (process.env.QSEC_INDEX || CONTRACTS.index) as `0x${string}`;
const from = Number(process.env.QSEC_DEPLOY_BLOCK ?? CONTRACTS.deployBlock);
if (!Number.isInteger(id) || id < 1) {
  console.log("usage: publisher:rebuild -- <snapshot id> [leaf file] [--spot N]");
  process.exit(2);
}
if (!/^0x[0-9a-fA-F]{40}$/.test(index)) {
  console.log("QsecIndex is not deployed yet (src/config/contracts.ts), or pass QSEC_INDEX");
  process.exit(2);
}
let bad = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}`);
  if (!ok) bad++;
};
const topic = toEventSelector("SnapshotPublished(uint256,address,uint64,bytes32,bytes32,uint32,address[],uint256[],uint256[],string)");
const head = Number(BigInt(await rpc<string>("eth_blockNumber")));
const idTopic = `0x${id.toString(16).padStart(64, "0")}`;
const logs = await rpc<{ data: Hex; topics: Hex[] }[]>("eth_getLogs", [{ address: index, topics: [topic, idTopic], fromBlock: hex(from), toBlock: hex(head) }]);
if (!logs.length) {
  console.log(`no SnapshotPublished event for id ${id}`);
  process.exit(2);
}
const ev = decodeEventLog({ abi: indexAbi, data: logs[0].data, topics: logs[0].topics as [Hex, ...Hex[]] }).args as unknown as {
  snapshotBlock: bigint; root: Hex; leavesHash: Hex; accounts: number; totals: bigint[]; uri: string; publisher: string;
};
console.log(`snapshot ${id}: block ${ev.snapshotBlock}, publisher ${ev.publisher}, ${ev.accounts} accounts, file ${ev.uri}`);
const given = args[1] && !args[1].startsWith("--") ? args[1] : null;
let bytes: Uint8Array | null = null;
const local = path.join(here, "..", "public", "snapshots", `${ev.leavesHash}.json`);
if (given && !/^https?:/.test(given)) bytes = new Uint8Array(fs.readFileSync(given));
else if (!given && fs.existsSync(local)) bytes = new Uint8Array(fs.readFileSync(local));
else {
  const r = await fetch(given ?? ev.uri);
  if (r.ok) bytes = new Uint8Array(await r.arrayBuffer());
}
if (!bytes) {
  console.log("leaf file not found (give a path or URL)");
  process.exit(2);
}
const re = recheckFile(bytes);
check(re.leavesHash === ev.leavesHash, `keccak256(leaf file) ${re.leavesHash} equals the hash on chain`);
check(re.root === ev.root, `recomputed root ${re.root} equals the root on chain`);
check(re.leaves.length === Number(ev.accounts), `${re.leaves.length} leaves equals the account count on chain`);
check(re.totals.length === ev.totals.length && re.totals.every((t, i) => t === ev.totals[i]), "recomputed totals equal the totals on chain");
check(re.file.snapshotBlock === Number(ev.snapshotBlock), "file block equals the snapshot block");
const si = args.indexOf("--spot");
if (si > 0) {
  const n = Number(args[si + 1] ?? 5);
  const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)"]);
  for (let k = 0; k < n; k++) {
    const leaf = re.leaves[Math.floor(Math.random() * re.leaves.length)];
    try {
      const nonce = Number(BigInt(await rpc<string>("eth_getTransactionCount", [leaf.account, hex(ev.snapshotBlock)])));
      const eth = BigInt(await rpc<string>("eth_getBalance", [leaf.account, hex(ev.snapshotBlock)]));
      const tok = re.file.assets[1];
      const t = BigInt(await rpc<string>("eth_call", [{ to: tok.address, data: encodeFunctionData({ abi: ERC20, functionName: "balanceOf", args: [leaf.account] }) }, hex(ev.snapshotBlock)]));
      check(nonce === leaf.nonce && eth === leaf.balances[0] && t === leaf.balances[1], `spot ${leaf.account}: nonce, ETH and ${tok.symbol} at the snapshot block`);
    } catch (e) {
      console.log(`skip spot check (${String(e).slice(0, 120)}): the snapshot block needs an archive node`);
      break;
    }
  }
}
process.exit(bad ? 1 : 0);
