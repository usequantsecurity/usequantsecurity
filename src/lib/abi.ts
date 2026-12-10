import type { Abi } from "viem";
import proofAbi from "@/lib/contracts/proof-abi.json";
import indexAbi from "@/lib/contracts/index-abi.json";

export const PROOF_ABI = proofAbi as Abi;
export const INDEX_ABI = indexAbi as Abi;
