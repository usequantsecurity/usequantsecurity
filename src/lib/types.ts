import type { health, indexSummary } from "@/lib/server/summary";
import type { AddressLive } from "@/lib/server/chainreads";
import type { RawTx } from "@/lib/server/txs";

/* JSON shapes of the API routes (bigints arrive as decimal strings). */
export type Health = Awaited<ReturnType<typeof health>>;
export type IndexSummary = Awaited<ReturnType<typeof indexSummary>>;
export type { AddressLive, RawTx };
export type LatestTx = { block: number; time: number; tx: RawTx; candidates: number; skippedTypes: Record<string, number> };
