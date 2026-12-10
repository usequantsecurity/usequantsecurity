import "server-only";
import { decodeEventLog, toEventSelector, type Hex } from "viem";
import { CONTRACTS, TEAM_PUBLISHER, indexLive, proofLive } from "@/config/contracts";
import { INDEX_ABI, PROOF_ABI } from "@/lib/abi";
import { rpc } from "@/lib/feeds/rpc";
import { scanBack, type Reader } from "@/lib/logscan";

/*
 * Everything the index pages show comes from the two contracts' event logs, read from the deploy block to the head
 * (the official RPC accepts 10,000,000 blocks per address-filtered query). Cached for 30 s per server instance with a
 * single flight, so a burst of visitors costs one scan.
 */

type RawLog = { address: string; topics: Hex[]; data: Hex; blockNumber: string; transactionHash: string; logIndex: string };

export type SnapshotRow = {
  id: number;
  publisher: string;
  snapshotBlock: number;
  root: string;
  leavesHash: string;
  accounts: number;
  assets: string[];
  totals: string[];
  supplies: string[];
  uri: string;
  txHash: string;
  logBlock: number;
  challenges: { account: string; challenger: string; provenAtBlock: number; txHash: string; logBlock: number }[];
  team: boolean;
};

export type ExposureRow = { account: string; txHash: string; chainIdTx: number; txType: number; provenAtBlock: number; submitter: string; logTx: string; logBlock: number; first: boolean };

export type IndexView = {
  deployed: boolean;
  head: number;
  readAt: number;
  snapshots: SnapshotRow[];
  exposures: ExposureRow[];
  gaps: [number, number][];
  teamPublisher: string;
};

const SNAP = toEventSelector("SnapshotPublished(uint256,address,uint64,bytes32,bytes32,uint32,address[],uint256[],uint256[],string)");
const CHAL = toEventSelector("SnapshotChallenged(uint256,address,address,uint64,uint64)");
const EXPO = toEventSelector("Exposed(address,bytes32,bytes32,bytes32,uint256,uint8,uint64,address)");
const ADDED = toEventSelector("ExposureProofAdded(address,bytes32,uint256,uint8,address)");

const tooLarge = (m: string) => /exceeds limit|more than|too many|range/i.test(m);

function reader(addresses: string[]): Reader<RawLog> {
  return async (from, to) => {
    try {
      const logs = await rpc<RawLog[]>("eth_getLogs", [{ address: addresses, fromBlock: `0x${from.toString(16)}`, toBlock: `0x${to.toString(16)}` }]);
      return { ok: true, logs };
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      return { ok: false, error: tooLarge(m) ? { kind: "too-large" } : { kind: "failed", message: m } };
    }
  };
}

async function build(): Promise<IndexView> {
  const head = Number(BigInt(await rpc<string>("eth_blockNumber", [])));
  const base: IndexView = { deployed: false, head, readAt: Math.floor(Date.now() / 1000), snapshots: [], exposures: [], gaps: [], teamPublisher: TEAM_PUBLISHER.toLowerCase() };
  if (!proofLive() && !indexLive()) return base;
  const addrs = [CONTRACTS.proof, CONTRACTS.index].filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a));
  const res = await scanBack(reader(addrs), CONTRACTS.deployBlock, head, { maxCalls: 40 });
  const logs = res.logs.sort((a, b) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex)));
  const snaps = new Map<number, SnapshotRow>();
  const exposures: ExposureRow[] = [];
  for (const l of logs) {
    const t0 = l.topics[0];
    const logBlock = Number(BigInt(l.blockNumber));
    try {
      if (t0 === SNAP) {
        const d = decodeEventLog({ abi: INDEX_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] }).args as unknown as {
          id: bigint; publisher: string; snapshotBlock: bigint; root: string; leavesHash: string; accounts: number; assets: string[]; totals: bigint[]; supplies: bigint[]; uri: string;
        };
        snaps.set(Number(d.id), {
          id: Number(d.id),
          publisher: d.publisher.toLowerCase(),
          snapshotBlock: Number(d.snapshotBlock),
          root: d.root,
          leavesHash: d.leavesHash,
          accounts: Number(d.accounts),
          assets: d.assets.map((a) => a.toLowerCase()),
          totals: d.totals.map(String),
          supplies: d.supplies.map(String),
          uri: d.uri,
          txHash: l.transactionHash,
          logBlock,
          challenges: [],
          team: TEAM_PUBLISHER !== "" && d.publisher.toLowerCase() === TEAM_PUBLISHER.toLowerCase(),
        });
      } else if (t0 === CHAL) {
        const d = decodeEventLog({ abi: INDEX_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] }).args as unknown as { id: bigint; account: string; challenger: string; provenAtBlock: bigint };
        snaps.get(Number(d.id))?.challenges.push({ account: d.account.toLowerCase(), challenger: d.challenger.toLowerCase(), provenAtBlock: Number(d.provenAtBlock), txHash: l.transactionHash, logBlock });
      } else if (t0 === EXPO || t0 === ADDED) {
        const d = decodeEventLog({ abi: PROOF_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] }).args as unknown as {
          account: string; txHash: string; chainIdTx: bigint; txType: number; provenAtBlock?: bigint; submitter: string;
        };
        exposures.push({
          account: d.account.toLowerCase(),
          txHash: d.txHash,
          chainIdTx: Number(d.chainIdTx),
          txType: Number(d.txType),
          provenAtBlock: d.provenAtBlock !== undefined ? Number(d.provenAtBlock) : 0,
          submitter: d.submitter.toLowerCase(),
          logTx: l.transactionHash,
          logBlock,
          first: t0 === EXPO,
        });
      }
    } catch {
      // a log that does not decode is not ours
    }
  }
  return { ...base, deployed: true, snapshots: [...snaps.values()].sort((a, b) => b.id - a.id), exposures: exposures.reverse(), gaps: res.gaps };
}

let cache: { at: number; value: IndexView } | null = null;
let inflight: Promise<IndexView> | null = null;

export async function indexView(): Promise<IndexView> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  if (!inflight) {
    inflight = build()
      .then((v) => {
        cache = { at: Date.now(), value: v };
        return v;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** The snapshot stream the site shows by default: the team publisher's, or (before one is named) none. */
export function teamSnapshots(v: IndexView) {
  return v.snapshots.filter((s) => s.team);
}
