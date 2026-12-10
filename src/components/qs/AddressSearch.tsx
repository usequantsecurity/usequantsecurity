"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EXAMPLE_ADDRESS } from "@/config/contracts";

/* Address box: prefilled with a real Robinhood Chain account so one click shows a result. */
export function AddressSearch({ initial = EXAMPLE_ADDRESS, cta = "Check an address" }: { initial?: string; cta?: string }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const a = v.trim();
        if (!/^0x[0-9a-fA-F]{40}$/.test(a)) {
          setErr("An address is 0x followed by 40 hex characters.");
          return;
        }
        setErr(null);
        router.push(`/address/${a.toLowerCase()}`);
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="addr">Robinhood Chain address</label>
        <input id="addr" className="field" value={v} onChange={(e) => setV(e.target.value)} spellCheck={false} autoComplete="off" data-testid="addr-input" />
        <button type="submit" className="pill pill-white shrink-0" data-testid="addr-go">{cta}</button>
      </div>
      {err ? <span className="text-[13px] text-bad">{err}</span> : <span className="text-[13px] text-dim">Prefilled with an ordinary Robinhood Chain account so one click shows a real result.</span>}
    </form>
  );
}
