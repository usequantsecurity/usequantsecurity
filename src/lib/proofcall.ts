import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, OVERRIDE_ADDRESS, proofLive } from "@/config/contracts";
import { PROOF_ABI } from "@/lib/abi";
import { rpcCall } from "@/lib/client";
import bytecode from "@/lib/contracts/bytecode.json";

/*
 * Asks QsecExposureProof.checkProof (a view that never reverts on a valid encoding) through eth_call. Before the contract is
 * deployed, the same compiled runtime is placed at a fixed address with an eth_call state override, so the answer comes from
 * the exact code /deploy would deploy, executed by a Robinhood Chain node; nothing is stored either way.
 */

export const STATUS_TEXT = [
  "New: this address has no proof recorded yet; submitting would record it.",
  "Already proven: the address has a proof; submitting would add this transaction as an extra proof.",
  "This transaction was already used for a proof.",
  "The key does not match the signer.",
] as const;

export type CheckAnswer = { signer: string; txHash: string; chainIdTx: number; txType: number; status: number; where: "deployed" | "override"; target: string };

export async function checkProofCall(raw: Hex, pubKey: Hex): Promise<CheckAnswer> {
  const data = encodeFunctionData({ abi: PROOF_ABI, functionName: "checkProof", args: [raw, pubKey] });
  const live = proofLive();
  const target = live ? CONTRACTS.proof : OVERRIDE_ADDRESS;
  const params: unknown[] = [{ to: target, data }, "latest"];
  if (!live) params.push({ [OVERRIDE_ADDRESS]: { code: (bytecode as { QsecExposureProof: { runtime: string } }).QsecExposureProof.runtime } });
  const out = await rpcCall<Hex>("eth_call", params);
  const [signer, txHash, chainIdTx, txType, status] = decodeFunctionResult({ abi: PROOF_ABI, functionName: "checkProof", data: out }) as readonly [string, string, bigint, number, number];
  return { signer, txHash, chainIdTx: Number(chainIdTx), txType: Number(txType), status: Number(status), where: live ? "deployed" : "override", target };
}

export const submitProofData = (raw: Hex, pubKey: Hex) => encodeFunctionData({ abi: PROOF_ABI, functionName: "submitProof", args: [raw, pubKey] });
