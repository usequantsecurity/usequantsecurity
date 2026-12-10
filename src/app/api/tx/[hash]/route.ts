import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { bad, fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { rawTxByHash } from "@/lib/server/txs";

export const dynamic = "force-dynamic";

/* Raw signed bytes of one Robinhood Chain transaction, rebuilt from its fields and checked against its hash. */
export async function GET(request: Request, ctx: { params: Promise<{ hash: string }> }) {
  const { hash } = await ctx.params;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) return bad("A transaction hash is 0x followed by 64 hex characters.");
  if (!(await allowPublic(getStore(), request, "tx", 30, 600))) return tooMany();
  try {
    const r = await rawTxByHash(hash);
    if (r.status === "ok") return ok(r.tx, 300);
    const msg =
      r.status === "not-found"
        ? "Robinhood Chain does not know this transaction."
        : r.status === "unsupported"
          ? `Transaction type ${r.type} is not supported (legacy, 0x01, 0x02 and 0x04 are; Arbitrum system types 0x64 to 0x6a carry no user signature).`
          : "The rebuilt bytes did not hash to this transaction, so they are not used.";
    return NextResponse.json({ error: msg }, { status: r.status === "not-found" ? 404 : 422, headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
