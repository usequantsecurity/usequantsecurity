import { allowPublic, tooMany } from "@/lib/guard";
import { fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { health } from "@/lib/server/summary";

export const dynamic = "force-dynamic";

/* Publisher heartbeat: contracts, team publisher gas balance, age of the latest snapshot (late after 26 h). */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "health", 30, 600))) return tooMany();
  try {
    return ok(await health(), 15);
  } catch (e) {
    return fail(e);
  }
}
