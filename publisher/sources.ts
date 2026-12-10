/*
 * Extra candidate sources besides the Transfer log scan. Each returns lowercase addresses and says whether it ran.
 * - Accounts with a QsecExposureProof record (Exposed events since the contract's deploy block).
 * - Optional: Blockscout PRO API (BLOCKSCOUT_API_KEY, a free proapi_ key from dev.blockscout.com) token holder lists and
 *   the top ETH accounts. Blockscout only suggests addresses; every balance and status is read from the chain.
 */
import { hex, rpc } from "./chain";
import type { CoverageSource } from "./snapshot";

export async function proofAccounts(proof: `0x${string}` | null, fromBlock: number, toBlock: number, exposedTopic: string): Promise<{ accounts: string[]; source: CoverageSource }> {
  if (!proof || fromBlock <= 0) return { accounts: [], source: { name: "QsecExposureProof records", ok: false, detail: "contract not deployed yet" } };
  const out = new Set<string>();
  for (let lo = fromBlock; lo <= toBlock; lo += 5_000_000) {
    const hi = Math.min(toBlock, lo + 5_000_000 - 1);
    const logs = await rpc<{ topics: string[] }[]>("eth_getLogs", [{ address: proof, topics: [exposedTopic], fromBlock: hex(lo), toBlock: hex(hi) }]);
    for (const l of logs) out.add(`0x${l.topics[1].slice(26)}`.toLowerCase());
  }
  return { accounts: [...out], source: { name: "QsecExposureProof records", ok: true, detail: `${out.size} accounts with a proof, blocks ${fromBlock}–${toBlock}` } };
}

const API = "https://api.blockscout.com/v2/api";

async function bs(params: Record<string, string>, key: string): Promise<unknown[] | null> {
  const q = new URLSearchParams({ chain_id: "4663", ...params, apikey: key });
  const r = await fetch(`${API}?${q}`, { headers: { accept: "application/json" } });
  if (!r.ok) return null;
  const j = (await r.json().catch(() => null)) as { status?: string; result?: unknown } | null;
  return j && Array.isArray(j.result) ? j.result : null;
}

/** Holder lists for each token and the top ETH accounts, up to `pages` pages of 1,000 each. */
export async function blockscoutCandidates(tokens: string[], pages = 20): Promise<{ accounts: string[]; source: CoverageSource }> {
  const key = process.env.BLOCKSCOUT_API_KEY;
  if (!key) return { accounts: [], source: { name: "Blockscout PRO holder lists", ok: false, detail: "BLOCKSCOUT_API_KEY not configured" } };
  const out = new Set<string>();
  let failures = 0;
  for (const t of tokens) {
    for (let page = 1; page <= pages; page++) {
      const rows = await bs({ module: "token", action: "getTokenHolders", contractaddress: t, page: String(page), offset: "1000" }, key).catch(() => null);
      if (!rows) {
        failures++;
        break;
      }
      for (const r of rows) {
        const a = (r as { address?: string }).address;
        if (typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a)) out.add(a.toLowerCase());
      }
      if (rows.length < 1000) break;
    }
  }
  for (let page = 1; page <= pages; page++) {
    const rows = await bs({ module: "account", action: "listaccounts", page: String(page), offset: "1000" }, key).catch(() => null);
    if (!rows) {
      failures++;
      break;
    }
    for (const r of rows) {
      const a = (r as { address?: string }).address;
      if (typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a)) out.add(a.toLowerCase());
    }
    if (rows.length < 1000) break;
  }
  return { accounts: [...out], source: { name: "Blockscout PRO holder lists", ok: failures === 0, detail: `${out.size} addresses suggested${failures ? `, ${failures} list(s) failed` : ""}` } };
}
