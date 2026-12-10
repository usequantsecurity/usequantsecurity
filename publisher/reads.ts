/*
 * Reads at one snapshot block: balances (ETH through Multicall3.getEthBalance, stock tokens through balanceOf), code,
 * nonce, QsecExposureProof records, token supplies and Chainlink rounds. Everything at the same block number, so the
 * snapshot is one consistent picture. The official RPC keeps only recent state, so these reads must run within minutes of
 * the snapshot block; a "historical state not available" answer aborts the run (the next run picks a new block).
 */
import { decodeFunctionResult, encodeFunctionData, parseAbi, type Hex } from "viem";
import { hex, rpc } from "./chain";
import probeJson from "./probe-runtime.json";

const PROBE = probeJson as { runtime: Hex };
const PROBE_ABI = parseAbi(["function probe(address[] accounts) view returns (uint256[] sizes, bytes32[] heads)"]);
/** Unused address that receives the QsecCodeProbe runtime in the state override. */
const PROBE_AT = "0x00000000000000000000000000000000000c0de5";

export const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
const MC_ABI = parseAbi([
  "struct Call3 { address target; bool allowFailure; bytes callData; }",
  "struct Result { bool success; bytes returnData; }",
  "function aggregate3(Call3[] calls) payable returns (Result[] returnData)",
  "function getEthBalance(address addr) view returns (uint256 balance)",
]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function totalSupply() view returns (uint256)"]);
const FEED = parseAbi(["function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)", "function decimals() view returns (uint8)"]);
const PROOF = parseAbi(["function provenAtBlock(address) view returns (uint64)"]);

type Call3 = { target: `0x${string}`; allowFailure: boolean; callData: Hex };

export async function multicall(calls: Call3[], block: number): Promise<{ success: boolean; returnData: Hex }[]> {
  const data = encodeFunctionData({ abi: MC_ABI, functionName: "aggregate3", args: [calls] });
  const raw = await rpc<Hex>("eth_call", [{ to: MULTICALL3, data, gas: hex(200_000_000) }, hex(block)]);
  return decodeFunctionResult({ abi: MC_ABI, functionName: "aggregate3", data: raw }) as { success: boolean; returnData: Hex }[];
}

const u256 = (h: Hex) => (h && h.length >= 66 ? BigInt(h.slice(0, 66)) : 0n);

/** ETH + token balances of `accounts` at `block`; tokens in `tokens` order. Chunks of `per` accounts per multicall. */
export async function readBalances(accounts: `0x${string}`[], tokens: `0x${string}`[], block: number, per = 25, parallel = 3): Promise<bigint[][]> {
  const out: bigint[][] = new Array(accounts.length);
  const chunks: number[] = [];
  for (let i = 0; i < accounts.length; i += per) chunks.push(i);
  let next = 0;
  await Promise.all(
    Array.from({ length: parallel }, async () => {
      while (next < chunks.length) {
        const start = chunks[next++];
        const part = accounts.slice(start, start + per);
        const calls: Call3[] = [];
        for (const a of part) {
          calls.push({ target: MULTICALL3, allowFailure: false, callData: encodeFunctionData({ abi: MC_ABI, functionName: "getEthBalance", args: [a] }) });
          for (const t of tokens) calls.push({ target: t, allowFailure: false, callData: encodeFunctionData({ abi: ERC20, functionName: "balanceOf", args: [a] }) });
        }
        const res = await multicall(calls, block);
        if (process.env.QSEC_VERBOSE) console.log(`balances ${start + part.length}/${accounts.length}`);
        const w = 1 + tokens.length;
        part.forEach((_, k) => {
          out[start + k] = res.slice(k * w, (k + 1) * w).map((r) => u256(r.returnData));
        });
      }
    }),
  );
  return out;
}

/** code and nonce of each account at `block`, 50 accounts per JSON-RPC batch. */
/**
 * Code and nonce of each account at `block`.
 * Code: QsecCodeProbe (publisher/probe-runtime.json, never deployed) runs through eth_call with a state override and returns
 * the code size and first 32 bytes of up to `per` accounts per call. The returned string is "0x" (no code), the 23-byte
 * EIP-7702 designator (a delegated account still signs with its own key), or the first code bytes of a contract.
 * Nonce: one eth_getTransactionCount per account without contract code (contracts have no key, their nonce is not used),
 * `parallel` at a time, because the official RPC rate-limits the items of a JSON-RPC batch.
 */
export async function readCodeAndNonce(accounts: `0x${string}`[], block: number, per = 400, parallel = 3): Promise<{ code: string; nonce: number }[]> {
  const out: { code: string; nonce: number }[] = accounts.map(() => ({ code: "0x", nonce: 0 }));
  for (let i = 0; i < accounts.length; i += per) {
    const part = accounts.slice(i, i + per);
    const data = encodeFunctionData({ abi: PROBE_ABI, functionName: "probe", args: [part] });
    const raw = await rpc<Hex>("eth_call", [{ to: PROBE_AT, data, gas: hex(200_000_000) }, hex(block), { [PROBE_AT]: { code: PROBE.runtime } }]);
    const [sizes, heads] = decodeFunctionResult({ abi: PROBE_ABI, functionName: "probe", data: raw }) as readonly [readonly bigint[], readonly Hex[]];
    part.forEach((_, k) => {
      const size = Number(sizes[k]);
      if (size === 0) out[i + k].code = "0x";
      else out[i + k].code = size === 23 && heads[k].toLowerCase().startsWith("0xef0100") ? heads[k].slice(0, 48).toLowerCase() : heads[k].toLowerCase();
    });
  }
  const need = accounts.map((_, i) => i).filter((i) => out[i].code === "0x" || isDelegationCode(out[i].code));
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < need.length) {
      const i = need[next++];
      out[i].nonce = Number(BigInt(await rpc<string>("eth_getTransactionCount", [accounts[i], hex(block)])));
      if (process.env.QSEC_VERBOSE && ++done % 200 === 0) console.log(`nonce ${done}/${need.length}`);
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  return out;
}

const isDelegationCode = (code: string) => /^0xef0100[0-9a-f]{40}$/.test(code);

/** QsecExposureProof.provenAtBlock for each account at `block` (all 0 when the contract is not set). */
export async function readProvenAt(proof: `0x${string}` | null, accounts: `0x${string}`[], block: number, per = 200): Promise<number[]> {
  if (!proof) return accounts.map(() => 0);
  const out: number[] = [];
  for (let i = 0; i < accounts.length; i += per) {
    const part = accounts.slice(i, i + per);
    const res = await multicall(part.map((a) => ({ target: proof, allowFailure: true, callData: encodeFunctionData({ abi: PROOF, functionName: "provenAtBlock", args: [a] }) })), block);
    res.forEach((r) => out.push(r.success ? Number(u256(r.returnData)) : 0));
  }
  return out;
}

export async function readSupplies(tokens: `0x${string}`[], block: number): Promise<bigint[]> {
  const res = await multicall(tokens.map((t) => ({ target: t, allowFailure: false, callData: encodeFunctionData({ abi: ERC20, functionName: "totalSupply" }) })), block);
  return res.map((r) => u256(r.returnData));
}

export async function readRounds(feeds: `0x${string}`[], block: number) {
  const calls: Call3[] = feeds.flatMap((f) => [
    { target: f, allowFailure: true, callData: encodeFunctionData({ abi: FEED, functionName: "latestRoundData" }) },
    { target: f, allowFailure: true, callData: encodeFunctionData({ abi: FEED, functionName: "decimals" }) },
  ]);
  const res = await multicall(calls, block);
  return feeds.map((_, i) => {
    const r = res[2 * i];
    const d = res[2 * i + 1];
    if (!r.success) return { roundId: "0", answer: "0", updatedAt: 0, feedDecimals: 8 };
    const [roundId, answer, , updatedAt] = decodeFunctionResult({ abi: FEED, functionName: "latestRoundData", data: r.returnData }) as readonly [bigint, bigint, bigint, bigint, bigint];
    return { roundId: roundId.toString(), answer: answer.toString(), updatedAt: Number(updatedAt), feedDecimals: d.success ? Number(u256(d.returnData)) : 8 };
  });
}
