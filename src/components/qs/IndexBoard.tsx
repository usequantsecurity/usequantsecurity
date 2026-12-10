"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { explorerAddress, explorerBlock, explorerTx, shortAddress } from "@/config/brand";
import { amount18, pct, usd, usdValue, utc } from "@/lib/format";
import { useJson } from "@/lib/useJson";
import type { IndexSummary } from "@/lib/types";

type Latest = NonNullable<IndexSummary["latest"]>;

/* The exposure index from QsecIndex events + the hashed leaf file. Shows the owner step that is missing instead of numbers. */
export function IndexBoard({ compact = false }: { compact?: boolean }) {
  const { data, error } = useJson<IndexSummary>("/api/index", 120_000);
  if (!data) {
    return (
      <div className="panel p-6" data-testid="index-board">
        {error ? <p className="m-0 text-warn">{error}</p> : <div className="grid gap-3"><div className="progress-line" /><span className="text-[14px] text-mute">Reading QsecIndex events from Robinhood Chain…</span></div>}
      </div>
    );
  }
  if (!data.deployed || !data.latest) {
    const step = !data.deployed ? "QsecIndex is not deployed yet." : !data.teamPublisher ? "The team publisher is not configured yet." : "No snapshot has been published yet.";
    return (
      <div className="panel grid gap-4 p-6 md:p-8" data-testid="index-board" data-state={!data.deployed ? "not-deployed" : "no-snapshot"}>
        <span className="chip w-fit">no snapshot yet</span>
        <p className="h3 m-0">{step}</p>
        <p className="m-0 max-w-[720px] text-mute">
          Every number here comes from a snapshot whose Merkle root is recorded in QsecIndex. Until one exists there is nothing to show, and nothing is estimated. You can already check any address live, and run the proof check against the contract code.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link className="pill pill-white pill-sm" href="/address">Check an address</Link>
          <Link className="pill pill-line pill-sm" href="/prove">Run a proof check</Link>
        </div>
      </div>
    );
  }
  return <Board data={data} latest={data.latest} compact={compact} />;
}

function Board({ data, latest, compact }: { data: IndexSummary; latest: Latest; compact: boolean }) {
  const [grow, setGrow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGrow(true), 60);
    return () => clearTimeout(t);
  }, []);
  const rows = compact ? latest.assets.slice(0, 5) : latest.assets;
  return (
    <div className="grid min-w-0 gap-5" data-testid="index-board" data-state="ok">
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-5 py-4 text-[13px] text-mute">
          <span className="chip chip-lime">snapshot #{latest.id}</span>
          <span>
            Robinhood Chain block <a className="ulink" href={explorerBlock(latest.snapshotBlock)} target="_blank" rel="noreferrer">{latest.snapshotBlock.toLocaleString("en-US")}</a>
            {latest.blockTime ? ` · ${utc(latest.blockTime)}` : ""}
          </span>
          <span>{latest.accounts.toLocaleString("en-US")} account{latest.accounts === 1 ? "" : "s"} in the tree</span>
          <a className="ulink" href={explorerTx(latest.txHash)} target="_blank" rel="noreferrer">publish tx</a>
        </div>
        <div className="overflow-x-auto">
          <table className="table-x min-w-[720px]">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Held by covered accounts</th>
                <th className="w-[34%]">Key visible · no key seen · contracts</th>
                <th>Value with a visible key</th>
                <th>Share of supply covered</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a, i) => {
                const t = a.totals.map((x) => BigInt(x));
                const sum = t[0] + t[1] + t[2] + t[3];
                const vis = t[1] + t[2];
                const w = (x: bigint) => (sum === 0n ? 0 : Number((x * 10000n) / sum) / 100);
                return (
                  <tr key={a.address} data-reveal style={{ ["--d" as string]: `${i * 60}ms` }}>
                    <td className="font-normal">{a.symbol}</td>
                    <td className="mono">{amount18(sum)}</td>
                    <td>
                      <div className="bar" aria-label={`${pct(vis, sum)} with a visible key`}>
                        <span style={{ width: grow ? `${w(vis)}%` : 0, background: "var(--color-lime)" }} />
                        <span style={{ width: grow ? `${w(t[0])}%` : 0, background: "#5b5b58" }} />
                        <span style={{ width: grow ? `${w(t[3])}%` : 0, background: "#2f2f33" }} />
                      </div>
                      <span className="mt-1 block text-[12px] text-mute">
                        {pct(vis, sum)} · {pct(t[0], sum)} · {pct(t[3], sum)}
                      </span>
                    </td>
                    <td className="mono">
                      {a.price ? usd(usdValue(vis, a.price.answer)) : <span className="text-dim">no feed</span>}
                    </td>
                    <td className="text-mute">{a.symbol === "ETH" ? "not measurable (ETH holders cannot be listed)" : pct(sum, BigInt(a.supply))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="m-0 border-t border-line px-5 py-4 text-[12.5px] leading-relaxed text-dim">
          Key visible = the account has sent a transaction (nonce above zero) or has a proof in QsecExposureProof. No key seen = no transaction from it on Robinhood Chain; its key may still be visible on another chain or through an off-chain signature. Contracts have no private key. USD uses the Chainlink answer read at the snapshot block
          {latest.assets[0]?.price ? ` (ETH feed updated ${utc(latest.assets[0].price.updatedAt)})` : ""}.
        </p>
      </div>
      {!compact ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="panel-tight grid min-w-0 gap-2 p-5 text-[14px] [overflow-wrap:anywhere]">
            <span className="eyebrow">Snapshot data</span>
            <span>Root <span className="mono text-mute">{latest.root}</span></span>
            <span>Leaf file hash <span className="mono text-mute">{latest.leavesHash}</span></span>
            <span>
              Leaf file:{" "}
              {latest.file === "ok" ? (
                <span className="text-lime">found, keccak256 matches the hash on chain</span>
              ) : latest.file === "mismatch" ? (
                <span className="text-bad">found but does not match the hash on chain, not used</span>
              ) : (
                <span className="text-warn">not found on this site</span>
              )}
              {latest.uri ? <> · <a className="ulink" href={latest.uri} target="_blank" rel="noreferrer">published copy</a></> : null}
            </span>
            {latest.kindCounts ? (
              <span className="text-mute">
                Accounts: {latest.kindCounts[1].toLocaleString("en-US")} key seen by nonce, {latest.kindCounts[2].toLocaleString("en-US")} proven, {latest.kindCounts[0].toLocaleString("en-US")} no key seen, {latest.kindCounts[3].toLocaleString("en-US")} contracts
              </span>
            ) : null}
            <span className="text-mute">Challenges accepted against it: {latest.challenges}</span>
          </div>
          <div className="panel-tight grid min-w-0 content-start gap-2 p-5 text-[14px] [overflow-wrap:anywhere]">
            <span className="eyebrow">Who published it</span>
            <span>
              The team publisher <a className="mono ulink" href={explorerAddress(latest.publisher)} target="_blank" rel="noreferrer">{shortAddress(latest.publisher)}</a>, a server key run by the QuantSecurity team once a day. It only pays gas; it cannot change a recorded root or a proof.
            </span>
            {latest.coverage ? (
              <span className="text-mute">
                Candidates read: {latest.coverage.candidates.toLocaleString("en-US")}. Sources: {latest.coverage.sources.map((s) => `${s.name}${s.ok ? "" : " (not used)"}`).join("; ")}.
              </span>
            ) : null}
            {data.otherPublishers.length ? (
              <span className="text-mute">Other publishers with their own streams: {data.otherPublishers.length}. Their snapshots are listed on their snapshot pages, not mixed in here.</span>
            ) : (
              <span className="text-mute">No other publisher has posted a stream yet. Anyone can run the open publisher and post their own.</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
