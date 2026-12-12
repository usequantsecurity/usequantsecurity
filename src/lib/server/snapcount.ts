import "server-only";
import { unstable_cache } from "next/cache";
import type { SnapshotCounts } from "@/config/snapshotcopy";
import { indexView } from "@/lib/server/indexview";

/*
 * Snapshot counts for state-dependent copy, from the same QsecIndex event read the index pages use (indexView, 30 s single
 * flight), kept for 60 s across renders. A failed read is thrown inside the cache (so it is never stored) and answered with
 * null here; callers then use the wording that is true with or without a snapshot.
 */
const read = unstable_cache(
  async () => {
    const v = await indexView();
    if (!v.deployed) return { team: 0, all: 0 };
    return { team: v.snapshots.filter((s) => s.team).length, all: v.snapshots.length };
  },
  ["qsec-snapshot-counts"],
  { revalidate: 60 },
);

export async function snapshotCounts(timeoutMs = 8_000): Promise<SnapshotCounts> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([read(), new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), timeoutMs)))]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
