import "server-only";
import { keccak256, type Hex } from "viem";
import { rpc } from "@/lib/feeds/rpc";
import { rawFromRpcTx, SUPPORTED_TYPES, type RpcTx } from "@/lib/txcodec";

/*
 * Raw signed transactions from the chain. The Robinhood Chain RPC has no eth_getRawTransactionByHash, so the raw bytes are
 * rebuilt from the transaction's fields; a rebuild is returned only when keccak256(raw) equals the transaction hash, which
 * proves the bytes are exactly what the sender signed and broadcast.
 */

export type RawTx = { hash: string; raw: Hex; from: string; type: number; blockNumber: number | null; chainId: number | null };

const HASH = /^0x[0-9a-fA-F]{64}$/;

export function rebuild(t: RpcTx): RawTx | null {
  if (!(SUPPORTED_TYPES as readonly string[]).includes(t.type)) return null;
  try {
    const raw = rawFromRpcTx(t);
    if (keccak256(raw).toLowerCase() !== t.hash.toLowerCase()) return null;
    return {
      hash: t.hash.toLowerCase(),
      raw,
      from: t.from.toLowerCase(),
      type: Number(BigInt(t.type)),
      blockNumber: t.blockNumber ? Number(BigInt(t.blockNumber)) : null,
      chainId: t.chainId ? Number(BigInt(t.chainId)) : null,
    };
  } catch {
    return null;
  }
}

export type TxLookup = { status: "ok"; tx: RawTx } | { status: "not-found" } | { status: "unsupported"; type: string } | { status: "mismatch" };

export async function rawTxByHash(hash: string): Promise<TxLookup> {
  if (!HASH.test(hash)) return { status: "not-found" };
  const t = await rpc<RpcTx | null>("eth_getTransactionByHash", [hash]);
  if (!t) return { status: "not-found" };
  if (!(SUPPORTED_TYPES as readonly string[]).includes(t.type)) return { status: "unsupported", type: t.type };
  const r = rebuild(t);
  return r ? { status: "ok", tx: r } : { status: "mismatch" };
}

type Block = { number: string; timestamp: string; transactions: RpcTx[] };

type Recent = { block: number; time: number; txs: RawTx[]; skipped: Record<string, number> };
let latest: { at: number; value: Recent } | null = null;
let inflight: Promise<Recent> | null = null;

/** Signed user transactions from the newest blocks (system transactions of type 0x64–0x6a are skipped). Cached 8 s. */
export async function recentSignedTxs(): Promise<Recent> {
  if (latest && Date.now() - latest.at < 8_000) return latest.value;
  if (!inflight) {
    inflight = (async () => {
      const headHex = await rpc<string>("eth_blockNumber", []);
      const head = Number(BigInt(headHex));
      const txs: RawTx[] = [];
      const skipped: Record<string, number> = {};
      let time = 0;
      let block = head;
      for (let n = head; n > head - 12 && txs.length < 6; n--) {
        const b = await rpc<Block | null>("eth_getBlockByNumber", [`0x${n.toString(16)}`, true]);
        if (!b) continue;
        if (n === head) time = Number(BigInt(b.timestamp));
        block = n;
        for (const t of b.transactions) {
          const r = rebuild(t);
          if (r) txs.push(r);
          else skipped[t.type] = (skipped[t.type] ?? 0) + 1;
        }
      }
      const value: Recent = { block, time, txs, skipped };
      latest = { at: Date.now(), value };
      return value;
    })().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}
