/*
 * Candidate discovery from Transfer logs of the covered stock tokens. The official RPC answers at most 10,000 logs per call,
 * and these tokens move thousands of times an hour, so windows adapt: a "too many logs" answer halves the window, a quiet
 * answer doubles it (up to MAX_WINDOW). The scan state lives in a JSON file so each run continues where the last stopped:
 * forward from the newest scanned block to the snapshot block, then backwards into history within a call budget.
 */
import fs from "node:fs";
import path from "node:path";
import { hex, rpc, RpcFailure } from "./chain";

export const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export const MAX_WINDOW = 400_000;
export const MIN_WINDOW = 1;

export type ScanState = {
  version: 1;
  fromBlock: number; // oldest block scanned (inclusive)
  toBlock: number; // newest block scanned (inclusive)
  /** lowercase address => earliest Transfer out found [block, txHash], or null when only seen receiving */
  accounts: Record<string, [number, string] | null>;
  /** true once the backwards scan reached `historyStart` */
  complete: boolean;
  historyStart: number;
};

type Log = { blockNumber: string; transactionHash: string; topics: string[] };
export type LogReader = (from: number, to: number) => Promise<Log[]>;

export const tooMany = (e: unknown) => e instanceof RpcFailure && /exceeds limit|too many|response size|more than \d+ results|query returned more/i.test(e.message);

export function emptyState(at: number, historyStart: number): ScanState {
  return { version: 1, fromBlock: at + 1, toBlock: at, accounts: {}, complete: false, historyStart };
}

export function loadState(file: string, at: number, historyStart: number): ScanState {
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8")) as ScanState;
    if (s.version === 1) return s;
  } catch {
    // first run
  }
  return emptyState(at, historyStart);
}

export function saveState(file: string, s: ScanState) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s));
  fs.renameSync(tmp, file);
}

const topicAddr = (t: string) => `0x${t.slice(26)}`.toLowerCase();
const ZERO = "0x0000000000000000000000000000000000000000";

export function absorb(state: ScanState, logs: Log[]) {
  for (const l of logs) {
    if (l.topics[0] !== TRANSFER || l.topics.length < 3) continue;
    const from = topicAddr(l.topics[1]);
    const to = topicAddr(l.topics[2]);
    const block = Number(BigInt(l.blockNumber));
    if (to !== ZERO && !(to in state.accounts)) state.accounts[to] = null;
    if (from !== ZERO) {
      const cur = state.accounts[from];
      if (!cur || block < cur[0]) state.accounts[from] = [block, l.transactionHash];
    }
  }
}

export function rpcReader(tokens: string[]): LogReader {
  return (from, to) => rpc<Log[]>("eth_getLogs", [{ address: tokens, topics: [TRANSFER], fromBlock: hex(from), toBlock: hex(to) }]);
}

/** Scans [from, to] upwards. Returns the number of calls used; stops early when `budget` runs out (state saved per window). */
export async function scanForward(state: ScanState, read: LogReader, to: number, budget: number, onWindow?: () => void): Promise<number> {
  let window = 20_000;
  let calls = 0;
  while (state.toBlock < to && calls < budget) {
    const lo = state.toBlock + 1;
    const hi = Math.min(to, lo + window - 1);
    calls++;
    try {
      absorb(state, await read(lo, hi));
      state.toBlock = hi;
      if (state.fromBlock > lo) state.fromBlock = lo;
      window = Math.min(MAX_WINDOW, window * 2);
      onWindow?.();
    } catch (e) {
      if (!tooMany(e)) throw e;
      if (window <= MIN_WINDOW) throw new Error(`a single block (${lo}) holds more than the node's log limit`);
      window = Math.max(MIN_WINDOW, Math.floor(window / 2));
    }
  }
  return calls;
}

/** Scans backwards from state.fromBlock - 1 to historyStart within `budget` calls. */
export async function scanBackward(state: ScanState, read: LogReader, budget: number, onWindow?: () => void): Promise<number> {
  let window = 20_000;
  let calls = 0;
  while (!state.complete && calls < budget) {
    const hi = state.fromBlock - 1;
    if (hi < state.historyStart) {
      state.complete = true;
      break;
    }
    const lo = Math.max(state.historyStart, hi - window + 1);
    calls++;
    try {
      absorb(state, await read(lo, hi));
      state.fromBlock = lo;
      if (lo === state.historyStart) state.complete = true;
      window = Math.min(MAX_WINDOW, window * 2);
      onWindow?.();
    } catch (e) {
      if (!tooMany(e)) throw e;
      if (window <= MIN_WINDOW) throw new Error(`a single block (${hi}) holds more than the node's log limit`);
      window = Math.max(MIN_WINDOW, Math.floor(window / 2));
    }
  }
  return calls;
}
