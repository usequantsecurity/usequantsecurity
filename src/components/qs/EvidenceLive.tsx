"use client";

import { useEffect, useState } from "react";
import { explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { rpcCall } from "@/lib/client";
import { age, ethFromWei, utc } from "@/lib/format";
import { useJson } from "@/lib/useJson";
import type { Health } from "@/lib/types";

type Receipt = { status: string; gasUsed: string; effectiveGasPrice: string; blockNumber: string } | null;

/* Heartbeat from /api/health; with `txs`, receipts of listed team transactions read from the chain (status + gas). */
export function EvidenceLive({ txs }: { txs?: { hash: string; label: string; reason: string }[] }) {
  if (txs) return <TxList txs={txs} />;
  return <Heartbeat />;
}

function Heartbeat() {
  const { data, error } = useJson<Health>("/api/health", 60_000);
  if (!data) return <p className="text-mute">{error ?? "Reading…"}</p>;
  const states: Record<string, string> = {
    "not-deployed": "Contracts not deployed yet.",
    "no-publisher": "Contracts live; the team publisher is not configured yet.",
    "no-snapshot": "Publisher configured; no snapshot published yet.",
    late: "Late: the latest team snapshot is older than 26 hours.",
    ok: "On time.",
  };
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3" data-testid="evidence-live">
      <div className="panel-tight grid gap-1 p-5">
        <span className="eyebrow">Publisher heartbeat</span>
        <span className={data.state === "ok" ? "text-lime" : data.state === "late" ? "text-warn" : ""}>{states[data.state]}</span>
        {data.latestSnapshot ? (
          <span className="text-[14px] text-mute">
            Snapshot #{data.latestSnapshot.id}, {age(data.latestSnapshot.ageSec)} ago ({utc(data.latestSnapshot.time)})
          </span>
        ) : null}
      </div>
      <div className="panel-tight grid gap-1 p-5">
        <span className="eyebrow">Publisher gas balance</span>
        {data.publisher.address ? (
          <>
            <a className="mono ulink w-fit" href={explorerAddress(data.publisher.address)} target="_blank" rel="noreferrer">{shortAddress(data.publisher.address)}</a>
            <span className={data.publisher.low ? "text-warn" : ""}>{ethFromWei(data.publisher.balanceWei)} ETH{data.publisher.low ? " (low, below 0.002 ETH)" : ""}</span>
          </>
        ) : (
          <span className="text-mute">not configured yet</span>
        )}
      </div>
      <div className="panel-tight grid gap-1 p-5">
        <span className="eyebrow">On chain so far</span>
        <span>{data.snapshots.toLocaleString("en-US")} snapshots · {data.exposures.toLocaleString("en-US")} addresses proven</span>
        <span className="text-[14px] text-mute">Head block {data.head.toLocaleString("en-US")}</span>
      </div>
    </div>
  );
}

function TxList({ txs }: { txs: { hash: string; label: string; reason: string }[] }) {
  const [r, setR] = useState<Record<string, Receipt>>({});
  useEffect(() => {
    let dead = false;
    (async () => {
      const out: Record<string, Receipt> = {};
      for (const t of txs) out[t.hash] = await rpcCall<Receipt>("eth_getTransactionReceipt", [t.hash]).catch(() => null);
      if (!dead) setR(out);
    })();
    return () => {
      dead = true;
    };
  }, [txs]);
  return (
    <div className="panel overflow-x-auto">
      <table className="table-x min-w-[640px]">
        <thead><tr><th>Transaction</th><th>What it shows</th><th>Status</th><th>Gas used</th></tr></thead>
        <tbody>
          {txs.map((t) => {
            const x = r[t.hash];
            return (
              <tr key={t.hash}>
                <td><a className="mono ulink" href={explorerTx(t.hash)} target="_blank" rel="noreferrer">{shortAddress(t.hash, 10, 6)}</a><br /><span className="text-mute">{t.label}</span></td>
                <td className="text-mute">{t.reason}</td>
                <td>{x === undefined ? "…" : x === null ? "not found" : x.status === "0x1" ? <span className="text-lime">success</span> : <span className="text-warn">reverted</span>}</td>
                <td className="mono">{x ? `${Number(BigInt(x.gasUsed)).toLocaleString("en-US")} (${ethFromWei((BigInt(x.gasUsed) * BigInt(x.effectiveGasPrice)).toString(), 8)} ETH)` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
