/*
 * JSON-RPC client for the publisher and the scripts (Node only). Talks to QSEC_RPC_URL when set; otherwise to the official
 * Robinhood Chain RPC, resolving its host over DNS-over-HTTPS (some networks answer the RPC hostname with a hijacked address)
 * and pinning the connection to that IP with the right TLS server name. Retries on HTTP 429 / busy answers with backoff.
 */
import https from "node:https";
import http from "node:http";

const OFFICIAL_HOST = "rpc.mainnet.chain.robinhood.com";

export class RpcFailure extends Error {
  constructor(message: string, readonly code: number | null = null, readonly data: string | null = null) {
    super(message);
  }
}

type Json = Record<string, unknown>;
let dohIps: string[] | null = null;

async function resolveOfficial(): Promise<string[]> {
  if (dohIps) return dohIps;
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${OFFICIAL_HOST}&type=A`, { headers: { accept: "application/dns-json" } });
  const j = (await r.json()) as { Answer?: { type: number; data: string }[] };
  dohIps = (j.Answer ?? []).filter((a) => a.type === 1).map((a) => a.data);
  if (!dohIps.length) throw new RpcFailure("DNS-over-HTTPS returned no A record for the official RPC");
  return dohIps;
}

async function postOnce(body: string): Promise<string> {
  const custom = process.env.QSEC_RPC_URL;
  if (custom) {
    const u = new URL(custom);
    const mod = u.protocol === "http:" ? http : https;
    return new Promise((res, rej) => {
      const req = mod.request(
        { hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) }, timeout: 60_000 },
        (r) => {
          let s = "";
          r.on("data", (c) => (s += c));
          r.on("end", () => (r.statusCode === 429 ? rej(new RpcFailure("RPC 429", 429)) : res(s)));
        },
      );
      req.on("error", rej);
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.end(body);
    });
  }
  const [ip] = await resolveOfficial();
  return new Promise((res, rej) => {
    const req = https.request(
      { host: ip, servername: OFFICIAL_HOST, path: "/", method: "POST", headers: { host: OFFICIAL_HOST, "content-type": "application/json", "content-length": Buffer.byteLength(body) }, timeout: 60_000 },
      (r) => {
        let s = "";
        r.on("data", (c) => (s += c));
        r.on("end", () => (r.statusCode === 429 ? rej(new RpcFailure("RPC 429", 429)) : res(s)));
      },
    );
    req.on("error", rej);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.end(body);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isBusy = (e: unknown) => e instanceof RpcFailure && (e.code === 429 || /too many requests/i.test(e.message));

/** Minimum pause between requests (the official RPC answers bursts with 429). */
const MIN_INTERVAL = Number(process.env.QSEC_RPC_MIN_INTERVAL_MS ?? 150);
let lastAt = 0;
async function paced(body: string) {
  const wait = lastAt + MIN_INTERVAL - Date.now();
  lastAt = Math.max(Date.now(), lastAt + MIN_INTERVAL);
  if (wait > 0) await sleep(wait);
  return postOnce(body);
}

async function post(body: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    try {
      const text = await paced(body);
      const parsed = JSON.parse(text) as Json | Json[];
      if (!Array.isArray(parsed) && parsed.error) {
        const e = parsed.error as { code?: number; message?: string; data?: string };
        throw new RpcFailure(e.message ?? "RPC error", e.code ?? null, typeof e.data === "string" ? e.data : null);
      }
      return parsed;
    } catch (e) {
      const transient = isBusy(e) || !(e instanceof RpcFailure);
      if (!transient || attempt >= 10) throw e;
      await sleep(Math.min(30_000, 800 * 2 ** attempt) + Math.floor(Math.random() * 300));
    }
  }
}

let nextId = 1;

export async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const out = (await post(JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }))) as Json;
  return out.result as T;
}

/** A batch; each entry resolves to its result or throws the entry's own error. Retries the whole batch when any entry is busy. */
export async function rpcBatch<T>(calls: { method: string; params: unknown[] }[]): Promise<T[]> {
  if (calls.length === 0) return [];
  // The official RPC rate-limits items inside a batch: only the items answered "busy" are sent again.
  const out = new Array<T>(calls.length);
  let todo = calls.map((_, i) => i);
  for (let attempt = 0; todo.length; attempt++) {
    const base = nextId;
    nextId += todo.length;
    const answer = (await post(JSON.stringify(todo.map((k, i) => ({ jsonrpc: "2.0", id: base + i, ...calls[k] }))))) as Json[] | Json;
    if (!Array.isArray(answer)) throw new RpcFailure("batch answered with a single object");
    const byId = new Map(answer.map((a) => [a.id as number, a]));
    const again: number[] = [];
    todo.forEach((k, i) => {
      const a = byId.get(base + i);
      const e = a?.error as { code?: number; message?: string; data?: string } | undefined;
      if (!a || (e && (e.code === 429 || /too many requests|rate limit/i.test(e.message ?? "")))) {
        again.push(k);
        return;
      }
      if (e) throw new RpcFailure(`${calls[k].method}: ${e.message ?? "error"}`, e.code ?? null, typeof e.data === "string" ? e.data : null);
      out[k] = a.result as T;
    });
    if (again.length && attempt >= 12) throw new RpcFailure(`batch still rate-limited after ${attempt} attempts`, 429);
    if (again.length) await sleep(Math.min(15_000, 500 * 2 ** Math.min(attempt, 5)));
    todo = again;
  }
  return out;
}

export const hex = (n: number | bigint) => `0x${BigInt(n).toString(16)}`;
