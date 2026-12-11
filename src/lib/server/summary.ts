import "server-only";
import { CONTRACTS, LATE_AFTER_SEC, LOW_BALANCE_WEI, TEAM_PUBLISHER, indexLive, proofLive } from "@/config/contracts";
import { SNAPSHOT_ASSETS } from "@/config/assets";
import { rpc } from "@/lib/feeds/rpc";
import { indexView, type SnapshotRow } from "@/lib/server/indexview";
import { loadLeafFile, type LeafFile } from "@/lib/server/leaffile";

/* What /index, the home console, /api/index and /api/health show: all derived from chain events + the hashed leaf file. */

export type AssetRow = {
  symbol: string;
  address: string;
  /** [no key seen, key seen (nonce), key proven, contract] in base units at the snapshot block. */
  totals: [string, string, string, string];
  supply: string;
  price: { answer: string; updatedAt: number; feed: string } | null;
};

export type SnapshotSummary = {
  id: number;
  publisher: string;
  team: boolean;
  snapshotBlock: number;
  blockTime: number | null;
  accounts: number;
  root: string;
  leavesHash: string;
  uri: string;
  txHash: string;
  challenges: number;
  file: "ok" | "missing" | "mismatch";
  assets: AssetRow[];
  coverage: LeafFile["coverage"] | null;
  kindCounts: [number, number, number, number] | null;
};

function rows(s: SnapshotRow, file: LeafFile | null): AssetRow[] {
  return s.assets.map((addr, i) => {
    const meta = SNAPSHOT_ASSETS.find((a) => a.address.toLowerCase() === addr);
    const fa = file?.assets.find((a) => a.address.toLowerCase() === addr);
    return {
      symbol: meta?.symbol ?? addr.slice(0, 8),
      address: addr,
      totals: [s.totals[i * 4], s.totals[i * 4 + 1], s.totals[i * 4 + 2], s.totals[i * 4 + 3]] as AssetRow["totals"],
      supply: s.supplies[i] ?? "0",
      price: fa && fa.answer !== "0" && fa.updatedAt > 0 ? { answer: fa.answer, updatedAt: fa.updatedAt, feed: fa.feed } : null,
    };
  });
}

export async function summarize(s: SnapshotRow): Promise<SnapshotSummary> {
  const f = await loadLeafFile(s.leavesHash);
  const file = f.status === "ok" ? f.loaded.file : null;
  let kindCounts: SnapshotSummary["kindCounts"] = null;
  if (file) {
    kindCounts = [0, 0, 0, 0];
    for (const l of file.leaves) kindCounts[l[1]]++;
  }
  return {
    id: s.id,
    publisher: s.publisher,
    team: s.team,
    snapshotBlock: s.snapshotBlock,
    blockTime: file?.blockTime ?? null,
    accounts: s.accounts,
    root: s.root,
    leavesHash: s.leavesHash,
    uri: s.uri,
    txHash: s.txHash,
    challenges: s.challenges.length,
    file: f.status,
    assets: rows(s, file),
    coverage: file?.coverage ?? null,
    kindCounts,
  };
}

export async function indexSummary() {
  const v = await indexView();
  const team = v.snapshots.filter((s) => s.team);
  const others = v.snapshots.filter((s) => !s.team);
  const latest = team[0] ? await summarize(team[0]) : null;
  const firstExposures = v.exposures.filter((e) => e.first);
  return {
    deployed: v.deployed,
    contracts: { proof: proofLive() ? CONTRACTS.proof : null, index: indexLive() ? CONTRACTS.index : null, deployBlock: CONTRACTS.deployBlock },
    teamPublisher: TEAM_PUBLISHER || null,
    head: v.head,
    readAt: v.readAt,
    latest,
    history: team.slice(0, 60).map((s) => ({ id: s.id, snapshotBlock: s.snapshotBlock, accounts: s.accounts, totals: s.totals, assets: s.assets, challenges: s.challenges.length, txHash: s.txHash })),
    otherPublishers: [...new Set(others.map((s) => s.publisher))].map((p) => ({ publisher: p, snapshots: others.filter((s) => s.publisher === p).length, latestId: others.find((s) => s.publisher === p)!.id })),
    exposures: { proven: firstExposures.length, extraProofs: v.exposures.length - firstExposures.length, recent: v.exposures.slice(0, 20) },
    gaps: v.gaps,
  };
}

export async function health() {
  const v = await indexView();
  const head = await rpc<{ timestamp: string; number: string }>("eth_getBlockByNumber", ["latest", false]);
  const now = Number(BigInt(head.timestamp));
  const team = v.snapshots.filter((s) => s.team);
  let latestAge: number | null = null;
  let latestTime: number | null = null;
  if (team[0]) {
    const b = await rpc<{ timestamp: string } | null>("eth_getBlockByNumber", [`0x${team[0].snapshotBlock.toString(16)}`, false]).catch(() => null);
    if (b) {
      latestTime = Number(BigInt(b.timestamp));
      latestAge = now - latestTime;
    }
  }
  let balance: string | null = null;
  if (TEAM_PUBLISHER) balance = BigInt(await rpc<string>("eth_getBalance", [TEAM_PUBLISHER, "latest"])).toString();
  return {
    chainId: 4663,
    head: Number(BigInt(head.number)),
    headTime: now,
    contracts: { proof: proofLive() ? CONTRACTS.proof : null, index: indexLive() ? CONTRACTS.index : null, deployed: v.deployed },
    publisher: {
      address: TEAM_PUBLISHER || null,
      balanceWei: balance,
      low: balance !== null ? BigInt(balance) < LOW_BALANCE_WEI : null,
    },
    latestSnapshot: team[0] ? { id: team[0].id, snapshotBlock: team[0].snapshotBlock, time: latestTime, ageSec: latestAge, late: latestAge !== null && latestAge > LATE_AFTER_SEC, txHash: team[0].txHash } : null,
    state: !v.deployed ? "not-deployed" : !TEAM_PUBLISHER ? "no-publisher" : !team[0] ? "no-snapshot" : latestAge !== null && latestAge > LATE_AFTER_SEC ? "late" : "ok",
    lateAfterSec: LATE_AFTER_SEC,
    snapshots: v.snapshots.length,
    exposures: v.exposures.filter((e) => e.first).length,
    // Build commit: Vercel sets VERCEL_GIT_COMMIT_SHA, the Docker image (Coolify) inlines SOURCE_COMMIT as NEXT_PUBLIC_COMMIT.
    commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.SOURCE_COMMIT || process.env.NEXT_PUBLIC_COMMIT || null,
  };
}
