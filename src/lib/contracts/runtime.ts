import { keccak256, type Hex } from "viem";
import bytecode from "@/lib/contracts/bytecode.json";

/*
 * The QsecExposureProof runtime this build carries: the code the one-click check runs through the eth_call state override
 * before deployment. Its keccak256 is what keccak256(eth_getCode(<QsecExposureProof>)) (the account's code hash) must
 * equal once deployed, so anyone can tie the override answer to the deployed contract with one read.
 * QsecIndex is not listed: its runtime holds an immutable (the proof address) that is only filled in at deployment.
 */
export const PROOF_RUNTIME = (bytecode as { QsecExposureProof: { runtime: string } }).QsecExposureProof.runtime as Hex;
export const PROOF_RUNTIME_KECCAK: Hex = keccak256(PROOF_RUNTIME);
