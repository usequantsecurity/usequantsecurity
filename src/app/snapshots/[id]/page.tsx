import Link from "next/link";
import { notFound } from "next/navigation";
import { explorerAddress, explorerBlock, explorerTx, shortAddress } from "@/config/brand";
import { indexView } from "@/lib/server/indexview";
import { summarize } from "@/lib/server/summary";
import { amount18, pct, utc } from "@/lib/format";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageMeta({ path: `/snapshots/${id}`, title: `Snapshot #${id} | QuantSecurity`, description: `Snapshot #${id} recorded in QsecIndex: block, root, leaf file hash, totals and challenges.`, noindex: true });
}

export default async function SnapshotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const v = await indexView().catch(() => null);
  if (!v) return <div className="wrap pt-20 text-warn">The chain could not be reached. Try again in a minute.</div>;
  const row = v.snapshots.find((s) => s.id === Number(id));
  if (!row) notFound();
  const s = await summarize(row);
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">QsecIndex snapshot</p>
      <h1 className="display rise mt-4">#{s.id}</h1>
      <p className="mt-4 text-[15px] text-mute">
        {s.team ? "Team publisher" : "Published by another publisher (not the team's stream)"}:{" "}
        <a className="mono ulink" href={explorerAddress(s.publisher)} target="_blank" rel="noreferrer">{shortAddress(s.publisher)}</a> ·{" "}
        block <a className="ulink" href={explorerBlock(s.snapshotBlock)} target="_blank" rel="noreferrer">{s.snapshotBlock.toLocaleString("en-US")}</a>
        {s.blockTime ? ` · ${utc(s.blockTime)}` : ""} · <a className="ulink" href={explorerTx(s.txHash)} target="_blank" rel="noreferrer">publish tx</a>
      </p>
      <div className="panel mt-10 grid gap-2 p-6 text-[14px]">
        <span>Root <span className="mono text-mute">{s.root}</span></span>
        <span>Leaf file hash <span className="mono text-mute">{s.leavesHash}</span></span>
        <span>Accounts {s.accounts.toLocaleString("en-US")} · leaf file {s.file === "ok" ? "verified against the hash on chain" : s.file}</span>
        {s.uri ? <span>Published at <a className="ulink [overflow-wrap:anywhere]" href={s.uri} target="_blank" rel="noreferrer">{s.uri}</a></span> : null}
        <span>Challenges accepted: {s.challenges}</span>
      </div>
      <div className="panel mt-6 overflow-x-auto">
        <table className="table-x min-w-[640px]">
          <thead>
            <tr><th>Asset</th><th>No key seen</th><th>Key seen (nonce)</th><th>Key proven</th><th>Contracts</th><th>Key visible</th></tr>
          </thead>
          <tbody>
            {s.assets.map((a) => {
              const t = a.totals.map((x) => BigInt(x));
              const sum = t[0] + t[1] + t[2] + t[3];
              return (
                <tr key={a.address}>
                  <td>{a.symbol}</td>
                  {t.map((x, i) => <td key={i} className="mono">{amount18(x)}</td>)}
                  <td>{pct(t[1] + t[2], sum)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-[14px] text-mute">
        Check one account&apos;s leaf on its <Link className="ulink" href="/address">address page</Link>; the challenge button appears there when the contract would accept one.
      </p>
    </div>
  );
}
