import { isAddress } from "@/config/brand";
import { allowPublic, tooMany } from "@/lib/guard";
import { addressLive } from "@/lib/server/chainreads";
import { bad, fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/* Live state of one address on Robinhood Chain: nonce, code, covered balances, Chainlink prices, proof record. */
export async function GET(request: Request, ctx: { params: Promise<{ a: string }> }) {
  const { a } = await ctx.params;
  if (!isAddress(a)) return bad("An address is 0x followed by 40 hex characters.");
  if (!(await allowPublic(getStore(), request, "address", 30, 600))) return tooMany();
  try {
    return ok(await addressLive(a), 10);
  } catch (e) {
    return fail(e);
  }
}
