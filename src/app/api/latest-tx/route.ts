import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { recentSignedTxs } from "@/lib/server/txs";
import { pickProveTx } from "@/lib/relaylimits";

export const dynamic = "force-dynamic";

/*
 * A real signed transaction from the newest Robinhood Chain blocks, rebuilt to its exact raw bytes (keccak256 checked
 * against the hash). Feeds "Prove one now": the browser recovers the public key from these bytes and asks the contract.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "latest-tx", 30, 600))) return tooMany();
  try {
    const v = await recentSignedTxs();
    if (!v.txs.length) return NextResponse.json({ error: "No signed user transaction in the newest blocks. Try again in a few seconds." }, { status: 404, headers: { "cache-control": "no-store" } });
    // Rotate through the found transactions so repeated clicks show different senders; skip ones too large for the relay.
    const pick = pickProveTx(v.txs, Date.now())!;
    return ok({ block: v.block, time: v.time, tx: pick, candidates: v.txs.length, skippedTypes: v.skipped }, 4);
  } catch (e) {
    return fail(e);
  }
}
