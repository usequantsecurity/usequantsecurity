"use client";

import Link from "next/link";
import { explorerTx, shortAddress } from "@/config/brand";
import { TYPE_NAMES } from "@/lib/txcodec";
import { pct } from "@/lib/format";
import { useJson } from "@/lib/useJson";
import type { IndexSummary } from "@/lib/types";

/* Snapshot history of the team stream and the newest exposure proofs, from contract events. */
export function IndexHistory() {
  const { data } = useJson<IndexSummary>("/api/index", 120_000);
  if (!data || !data.deployed) return null;
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
      <div>
        <h2 className="h3 m-0 mb-4">Snapshot history</h2>
        {data.history.length ? (
          <div className="panel overflow-x-auto">
            <table className="table-x min-w-[460px]">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Block</th>
                  <th>Accounts</th>
                  <th>ETH key visible</th>
                  <th>Challenges</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((s) => {
                  const t = s.totals.slice(0, 4).map((x) => BigInt(x));
                  const sum = t.reduce((a, b) => a + b, 0n);
                  return (
                    <tr key={s.id}>
                      <td><Link className="ulink" href={`/snapshots/${s.id}`}>{s.id}</Link></td>
                      <td><a className="mono ulink-grow ulink" href={explorerTx(s.txHash)} target="_blank" rel="noreferrer">{s.snapshotBlock.toLocaleString("en-US")}</a></td>
                      <td>{s.accounts.toLocaleString("en-US")}</td>
                      <td>{pct(t[1] + t[2], sum)}</td>
                      <td className={s.challenges ? "text-warn" : "text-mute"}>{s.challenges}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-mute">No snapshot from the team publisher yet.</p>
        )}
      </div>
      <div>
        <h2 className="h3 m-0 mb-4">Newest exposure proofs</h2>
        <p className="mb-4 text-[14px] text-mute">
          {data.exposures.proven.toLocaleString("en-US")} addresses proven, {data.exposures.extraProofs.toLocaleString("en-US")} extra proofs for addresses already proven (counted as events, not as new addresses).
        </p>
        {data.exposures.recent.length ? (
          <div className="panel overflow-x-auto">
            <table className="table-x min-w-[460px]">
              <thead>
                <tr>
                  <th>Address</th>
                  <th>Signed tx</th>
                  <th>Type</th>
                  <th>Proven at block</th>
                </tr>
              </thead>
              <tbody>
                {data.exposures.recent.map((e) => (
                  <tr key={`${e.logTx}-${e.account}`}>
                    <td><Link className="mono ulink-grow ulink" href={`/address/${e.account}`}>{shortAddress(e.account)}</Link></td>
                    <td><a className="mono ulink-grow ulink" href={explorerTx(e.txHash)} target="_blank" rel="noreferrer">{shortAddress(e.txHash, 8, 6)}</a></td>
                    <td>{TYPE_NAMES[e.txType] ?? e.txType}{e.chainIdTx !== 4663 ? ` · signed for chain id ${e.chainIdTx}` : ""}{e.first ? "" : " · extra"}</td>
                    <td>{e.first ? e.provenAtBlock.toLocaleString("en-US") : <a className="ulink-grow ulink" href={explorerTx(e.logTx)} target="_blank" rel="noreferrer">tx</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-mute">No proof submitted yet. <Link className="ulink" href="/prove">Submit one</Link>; the submitter pays only gas.</p>
        )}
      </div>
    </div>
  );
}
