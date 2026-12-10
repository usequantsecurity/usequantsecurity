/*
 * Raw signed transaction helpers, shared by the browser, the server and the scripts.
 * - rawFromRpcTx: rebuilds the exact signed bytes of a transaction from eth_getTransactionByHash fields (the Robinhood
 *   Chain RPC has no eth_getRawTransactionByHash). Callers must check keccak256(raw) === tx.hash before trusting it.
 * - signingHash: the digest the sender signed, plus the signature, for public key recovery.
 * Supported types: legacy (EIP-155 and pre-EIP-155), 0x01, 0x02, 0x04 — the same set QsecExposureProof accepts.
 */
import {
  keccak256,
  parseTransaction,
  serializeTransaction,
  recoverPublicKey,
  getAddress,
  type Hex,
  type TransactionSerializable,
} from "viem";

export type RpcTx = {
  type: string;
  hash: string;
  from: string;
  nonce: string;
  to: string | null;
  value: string;
  input: string;
  gas: string;
  gasPrice?: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  chainId?: string;
  accessList?: { address: string; storageKeys: string[] }[];
  authorizationList?: { chainId: string; address: string; nonce: string; yParity: string; r: string; s: string }[];
  v: string;
  r: string;
  s: string;
  yParity?: string;
  blockNumber?: string | null;
  blockHash?: string | null;
};

export const SUPPORTED_TYPES = ["0x0", "0x1", "0x2", "0x4"] as const;
export const TYPE_NAMES: Record<number, string> = { 0: "legacy", 1: "EIP-2930", 2: "EIP-1559", 4: "EIP-7702" };

const big = (h: string | undefined) => BigInt(h ?? "0x0");
const pad32 = (h: string): Hex => `0x${BigInt(h).toString(16).padStart(64, "0")}` as Hex;

export function rawFromRpcTx(t: RpcTx): Hex {
  const typeNum = Number(BigInt(t.type));
  const common = {
    nonce: Number(BigInt(t.nonce)),
    to: (t.to ?? undefined) as Hex | undefined,
    value: big(t.value),
    data: (t.input || "0x") as Hex,
    gas: big(t.gas),
  };
  const r = pad32(t.r);
  const s = pad32(t.s);
  if (typeNum === 0) {
    const v = big(t.v);
    const chainId = v === 27n || v === 28n ? undefined : Number((v - 35n) / 2n);
    const tx: TransactionSerializable = { ...common, type: "legacy", gasPrice: big(t.gasPrice), ...(chainId !== undefined ? { chainId } : {}) };
    return serializeTransaction(tx, { r, s, v });
  }
  const yParity = Number(BigInt(t.yParity ?? t.v));
  const accessList = (t.accessList ?? []).map((a) => ({ address: a.address as Hex, storageKeys: a.storageKeys as Hex[] }));
  const chainId = Number(BigInt(t.chainId ?? "0x0"));
  if (typeNum === 1) {
    return serializeTransaction({ ...common, type: "eip2930", chainId, gasPrice: big(t.gasPrice), accessList }, { r, s, yParity });
  }
  if (typeNum === 2) {
    return serializeTransaction(
      { ...common, type: "eip1559", chainId, maxFeePerGas: big(t.maxFeePerGas), maxPriorityFeePerGas: big(t.maxPriorityFeePerGas), accessList },
      { r, s, yParity },
    );
  }
  if (typeNum === 4) {
    const authorizationList = (t.authorizationList ?? []).map((a) => ({
      chainId: Number(BigInt(a.chainId)),
      address: a.address as Hex,
      nonce: Number(BigInt(a.nonce)),
      yParity: Number(BigInt(a.yParity)),
      r: pad32(a.r),
      s: pad32(a.s),
    }));
    return serializeTransaction(
      { ...common, type: "eip7702", chainId, maxFeePerGas: big(t.maxFeePerGas), maxPriorityFeePerGas: big(t.maxPriorityFeePerGas), accessList, authorizationList },
      { r, s, yParity },
    );
  }
  throw new Error(`transaction type ${t.type} carries no user signature`);
}

export type SigningInfo = {
  digest: Hex;
  signature: { r: Hex; s: Hex; yParity: number };
  chainId: number;
  txType: number;
};

export function signingHash(raw: Hex): SigningInfo {
  const first = parseInt(raw.slice(2, 4), 16);
  const txType = first >= 0xc0 ? 0 : first;
  if (![0, 1, 2, 4].includes(txType)) throw new Error(`unsupported transaction type 0x${first.toString(16)}`);
  const parsed = parseTransaction(raw) as TransactionSerializable & { r?: Hex; s?: Hex; v?: bigint; yParity?: number };
  if (!parsed.r || !parsed.s) throw new Error("transaction is not signed");
  let yParity: number;
  if (txType === 0) {
    const v = parsed.v ?? 0n;
    yParity = v === 27n || v === 28n ? Number(v - 27n) : Number((v - 35n) % 2n);
  } else {
    yParity = Number(parsed.yParity ?? 0);
  }
  const unsigned = { ...parsed } as Record<string, unknown>;
  delete unsigned.r;
  delete unsigned.s;
  delete unsigned.v;
  delete unsigned.yParity;
  const digest = keccak256(serializeTransaction(unsigned as TransactionSerializable));
  return { digest, signature: { r: parsed.r, s: parsed.s, yParity }, chainId: Number(parsed.chainId ?? 0), txType };
}

export type RecoveredKey = {
  address: `0x${string}`;
  /** 64-byte public key (x || y), without the 0x04 prefix: the form QsecExposureProof takes. */
  pubKey: Hex;
  digest: Hex;
  chainId: number;
  txType: number;
  rawHash: Hex;
};

/** Recovers the full public key of a raw signed transaction's sender. Runs entirely locally. */
export async function recoverFromRaw(raw: Hex): Promise<RecoveredKey> {
  const info = signingHash(raw);
  const pub = await recoverPublicKey({ hash: info.digest, signature: info.signature });
  const pubKey = `0x${pub.slice(4)}` as Hex;
  const address = getAddress(`0x${keccak256(pubKey).slice(-40)}`);
  return { address, pubKey, digest: info.digest, chainId: info.chainId, txType: info.txType, rawHash: keccak256(raw) };
}
