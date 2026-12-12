/*
 * Size limits of the site's JSON-RPC relay (/api/rpc), in a module without server or bytecode imports so the browser and the
 * /api/latest-tx picker can check a proof call against them before sending it.
 */

/** Largest request body the relay reads (capped read; the declared content-length is checked first). */
export const MAX_BODY = 90_000;
/** Call data limit in hex characters: a proof call carries a whole raw transaction (most are a few hundred bytes; 24 KB allowed). */
export const MAX_CALL_DATA = 50_000;

/**
 * Hex length (with 0x) of checkProof(bytes raw, bytes pubKey) / submitProof call data: selector, two offsets, then each bytes
 * argument as a length word plus its data padded to 32-byte words. The public key is 65 bytes.
 */
export function proofCallHexLength(rawHex: string): number {
  const rawBytes = Math.max(0, (rawHex.length - 2) / 2);
  const words = (n: number) => Math.ceil(n / 32) * 64;
  return 2 + 8 + 64 * 2 + 64 + words(rawBytes) + 64 + words(65);
}

/** True when the proof check for this raw transaction passes the relay's call data limit (and so its body limit). */
export const proofFitsRelay = (rawHex: string) => proofCallHexLength(rawHex) <= MAX_CALL_DATA;

/**
 * The transaction "Prove one now" shows: rotates every 4 s among the newest ones, preferring those whose check the relay
 * accepts. A large one (a contract deployment carries its whole init code) is used only when nothing else was found.
 */
export function pickProveTx<T extends { raw: string }>(txs: T[], nowMs: number): T | null {
  if (!txs.length) return null;
  const fit = txs.filter((t) => proofFitsRelay(t.raw));
  const pool = fit.length ? fit : txs;
  return pool[Math.floor(nowMs / 4000) % pool.length];
}
