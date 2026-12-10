import { isAddress } from "@/config/brand";
import { allowPublic, tooMany } from "@/lib/guard";
import { indexView } from "@/lib/server/indexview";
import { leafProof, loadLeafFile } from "@/lib/server/leaffile";
import { bad, fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/*
 * One account's leaf and Merkle proof in a snapshot, from the published leaf file (used only when its keccak256 equals the
 * leavesHash recorded on chain). The browser recomputes the root from these values; this route is not trusted for it.
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const account = new URL(request.url).searchParams.get("account") ?? "";
  if (!/^\d{1,9}$/.test(id) || !isAddress(account)) return bad("Use /api/snapshot/<id>/leaf?account=0x…");
  if (!(await allowPublic(getStore(), request, "leaf", 30, 600))) return tooMany();
  try {
    const v = await indexView();
    const snap = v.snapshots.find((s) => s.id === Number(id));
    if (!snap) return bad("No snapshot with this id on chain.");
    const f = await loadLeafFile(snap.leavesHash);
    if (f.status !== "ok") return ok({ snapshot: snap.id, root: snap.root, leavesHash: snap.leavesHash, file: f.status, leaf: null }, 30);
    const p = leafProof(f.loaded, account);
    return ok({ snapshot: snap.id, root: snap.root, leavesHash: snap.leavesHash, file: "ok", leaf: p ? { ...p.leaf, balances: p.leaf.balances.map(String) } : null, leafHash: p?.leafHash ?? null, proof: p?.proof ?? null, firstOut: p?.firstOut ?? null }, 60);
  } catch (e) {
    return fail(e);
  }
}
