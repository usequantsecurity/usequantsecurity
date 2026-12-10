import "server-only";
import { decodeFunctionResult, encodeFunctionData, parseAbi, type Hex } from "viem";
import { MULTICALL3, SNAPSHOT_ASSETS } from "@/config/assets";
import { CONTRACTS, proofLive } from "@/config/contracts";
import { PROOF_ABI } from "@/lib/abi";
import { rpc, rpcBatch } from "@/lib/feeds/rpc";

/* Live reads for one address and for the covered assets, all at one block through Multicall3. */

const MC = parseAbi([
  "struct Call3 { address target; bool allowFailure; bytes callData; }",
  "struct Result { bool success; bytes returnData; }",
  "function aggregate3(Call3[] calls) payable returns (Result[] returnData)",
  "function getEthBalance(address addr) view returns (uint256 balance)",
]);
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)", "function totalSupply() view returns (uint256)"]);
const FEED = parseAbi(["function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)"]);

type Call3 = { target: `0x${string}`; allowFailure: boolean; callData: Hex };

async function multicall(calls: Call3[], block: string) {
  const data = encodeFunctionData({ abi: MC, functionName: "aggregate3", args: [calls] });
  const raw = await rpc<Hex>("eth_call", [{ to: MULTICALL3, data, gas: "0x2faf080" }, block]);
  return decodeFunctionResult({ abi: MC, functionName: "aggregate3", data: raw }) as readonly { success: boolean; returnData: Hex }[];
}
const u = (h: Hex) => (h && h !== "0x" ? BigInt(h.slice(0, 66)) : 0n);

export type Price = { symbol: string; answer: string; updatedAt: number } | { symbol: string; answer: null; updatedAt: 0 };

export type AddressLive = {
  address: string;
  block: number;
  blockTime: number;
  nonce: number;
  code: "none" | "delegated" | "contract";
  delegate: string | null;
  balances: { symbol: string; address: string; amount: string }[];
  prices: Price[];
  provenAtBlock: number | null;
  exposure: { txHash: string; chainIdTx: number; txType: number } | null;
};

export async function addressLive(addr: `0x${string}`): Promise<AddressLive> {
  const headHex = await rpc<string>("eth_blockNumber", []);
  const block = Number(BigInt(headHex));
  const tag = `0x${block.toString(16)}`;
  const calls: Call3[] = [
    { target: MULTICALL3, allowFailure: true, callData: encodeFunctionData({ abi: MC, functionName: "getEthBalance", args: [addr] }) },
    ...SNAPSHOT_ASSETS.slice(1).map((a) => ({ target: a.address, allowFailure: true, callData: encodeFunctionData({ abi: ERC20, functionName: "balanceOf", args: [addr] }) })),
    ...SNAPSHOT_ASSETS.map((a) => ({ target: a.feed, allowFailure: true, callData: encodeFunctionData({ abi: FEED, functionName: "latestRoundData" }) })),
  ];
  const live = proofLive();
  if (live) calls.push({ target: CONTRACTS.proof as `0x${string}`, allowFailure: true, callData: encodeFunctionData({ abi: PROOF_ABI, functionName: "exposureOf", args: [addr] }) });
  const [res, batch, blk] = await Promise.all([
    multicall(calls, tag),
    rpcBatch<string>([
      { method: "eth_getTransactionCount", params: [addr, tag] },
      { method: "eth_getCode", params: [addr, tag] },
    ]),
    rpc<{ timestamp: string }>("eth_getBlockByNumber", [tag, false]),
  ]);
  const n = SNAPSHOT_ASSETS.length;
  const balances = SNAPSHOT_ASSETS.map((a, i) => ({ symbol: a.symbol, address: a.address, amount: (res[i].success ? u(res[i].returnData) : 0n).toString() }));
  const prices: Price[] = SNAPSHOT_ASSETS.map((a, i) => {
    const r = res[n + i];
    if (!r.success) return { symbol: a.symbol, answer: null, updatedAt: 0 };
    const d = decodeFunctionResult({ abi: FEED, functionName: "latestRoundData", data: r.returnData }) as readonly [bigint, bigint, bigint, bigint, bigint];
    return d[1] > 0n ? { symbol: a.symbol, answer: d[1].toString(), updatedAt: Number(d[3]) } : { symbol: a.symbol, answer: null, updatedAt: 0 };
  });
  let exposure: AddressLive["exposure"] = null;
  let provenAtBlock: number | null = null;
  if (live) {
    const r = res[2 * n];
    if (r?.success) {
      const e = decodeFunctionResult({ abi: PROOF_ABI, functionName: "exposureOf", data: r.returnData }) as unknown as { provenAtBlock: bigint; chainIdTx: bigint; txType: number; txHash: string };
      provenAtBlock = Number(e.provenAtBlock);
      if (provenAtBlock > 0) exposure = { txHash: e.txHash, chainIdTx: Number(e.chainIdTx), txType: Number(e.txType) };
    }
  }
  const code = (batch[1] ?? "0x").toLowerCase();
  const kind = code === "0x" ? "none" : code.startsWith("0xef0100") && code.length === 48 ? "delegated" : "contract";
  return {
    address: addr.toLowerCase(),
    block,
    blockTime: Number(BigInt(blk.timestamp)),
    nonce: Number(BigInt(batch[0] ?? "0x0")),
    code: kind,
    delegate: kind === "delegated" ? `0x${code.slice(8)}` : null,
    balances,
    prices,
    provenAtBlock,
    exposure,
  };
}
