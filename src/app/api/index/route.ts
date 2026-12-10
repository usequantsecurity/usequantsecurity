import { allowPublic, tooMany } from "@/lib/guard";
import { fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { indexSummary } from "@/lib/server/summary";

export const dynamic = "force-dynamic";

/* The index as JSON: latest team snapshot (totals per asset and kind, supplies, Chainlink prices at the snapshot), history, proofs. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "index", 30, 600))) return tooMany();
  try {
    return ok(await indexSummary(), 30);
  } catch (e) {
    return fail(e);
  }
}
