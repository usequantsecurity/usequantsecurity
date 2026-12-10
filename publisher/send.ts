/*
 * Signs and sends one transaction with a key read from a file path (the owner's file; this code never prints it).
 * EIP-1559 fees from the latest base fee, gas from eth_estimateGas + 30 %, balance checked first.
 */
import fs from "node:fs";
import { keccak256, type Hex } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { hex, rpc } from "./chain";

export function accountFromKeyFile(path: string): PrivateKeyAccount {
  const st = fs.statSync(path);
  if ((st.mode & 0o077) !== 0) throw new Error(`${path} is readable by other users; chmod 600 it first`);
  const text = fs.readFileSync(path, "utf8").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(text)) throw new Error(`${path} must hold 0x followed by 64 hex characters`);
  return privateKeyToAccount(text as Hex);
}

export type Sent = { hash: Hex; status: "success" | "reverted"; gasUsed: bigint; blockNumber: number; effectiveGasPrice: bigint };

export async function sendTx(account: PrivateKeyAccount, to: `0x${string}`, data: Hex, chainId = 4663): Promise<Sent> {
  const from = account.address;
  const [nonceHex, estimate, block, balanceHex] = await Promise.all([
    rpc<string>("eth_getTransactionCount", [from, "pending"]),
    rpc<string>("eth_estimateGas", [{ from, to, data }, "latest"]),
    rpc<{ baseFeePerGas: string }>("eth_getBlockByNumber", ["latest", false]),
    rpc<string>("eth_getBalance", [from, "latest"]),
  ]);
  const gas = (BigInt(estimate) * 13n) / 10n + 1n;
  const maxFeePerGas = BigInt(block.baseFeePerGas) * 2n + 1n;
  const need = gas * maxFeePerGas;
  if (BigInt(balanceHex) < need) throw new Error(`gas wallet ${from} holds ${BigInt(balanceHex)} wei, needs up to ${need} wei`);
  const raw = await account.signTransaction({ type: "eip1559", chainId, nonce: Number(BigInt(nonceHex)), to, data, gas, maxFeePerGas, maxPriorityFeePerGas: 0n, value: 0n });
  const hash = await rpc<Hex>("eth_sendRawTransaction", [raw]);
  if (hash.toLowerCase() !== keccak256(raw).toLowerCase()) throw new Error("node returned an unexpected hash");
  for (let i = 0; i < 120; i++) {
    const r = await rpc<{ status: string; gasUsed: string; blockNumber: string; effectiveGasPrice: string } | null>("eth_getTransactionReceipt", [hash]);
    if (r) return { hash, status: r.status === "0x1" ? "success" : "reverted", gasUsed: BigInt(r.gasUsed), blockNumber: Number(BigInt(r.blockNumber)), effectiveGasPrice: BigInt(r.effectiveGasPrice) };
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error(`no receipt for ${hash} after 120 s`);
}

export { hex };
