"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { CHAIN, explorerAddress, explorerBlock, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, indexLive } from "@/config/contracts";
import { INDEX_ABI } from "@/lib/abi";
import { explain, read } from "@/lib/client";
import { amount18, usd, usdValue, utc } from "@/lib/format";
import { hashPair, KIND_LABEL, leafHash } from "@/lib/merkle";
import { TYPE_NAMES } from "@/lib/txcodec";
import { useJson } from "@/lib/useJson";
import type { AddressLive, IndexSummary } from "@/lib/types";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { encodeFunctionData } from "viem";

type LeafAnswer = {
  snapshot: number;
  root: string;
  leavesHash: string;
  file: "ok" | "missing" | "mismatch";
  leaf: { account: string; kind: number; nonce: number; balances: string[] } | null;
  leafHash: string | null;
  proof: string[] | null;
  firstOut: [number, string] | null;
};

export function AddressView({ address }: { address: string }) {
  const live = useJson<AddressLive>(`/api/address/${address}`, 60_000);
  const idx = useJson<IndexSummary>("/api/index", 120_000);
  const d = live.data;
  return (
    <div className="grid gap-8">
      {live.error && !d ? <p className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-warn">{live.error}</p> : null}
      {!d ? (
        <div className="panel grid gap-3 p-6"><div className="progress-line" /><span className="text-mute">Reading {shortAddress(address)} from {CHAIN.name}…</span></div>
      ) : (
        <LiveCard d={d} />
      )}
      {d ? <SnapshotCard address={address} idx={idx.data} live={d} /> : null}
    </div>
  );
}

function verdict(d: AddressLive) {
  if (d.code === "contract") return { tone: "mute", h: "Contract", p: "This address has contract code and no private key of its own. Contracts are counted apart." };
  if (d.provenAtBlock && d.provenAtBlock > 0) return { tone: "lime", h: `Key proven at ${CHAIN.name} block ${d.provenAtBlock.toLocaleString("en-US")}`, p: "QsecExposureProof recovered this address's public key from a signed transaction and recorded it." };
  if (d.nonce > 0) return { tone: "lime", h: "Key visible on Robinhood Chain", p: `This address has sent ${d.nonce.toLocaleString("en-US")} transaction${d.nonce === 1 ? "" : "s"} here, and each one carries a signature anyone can turn back into its public key.` };
  return { tone: "mute", h: "No key seen on Robinhood Chain", p: "No transaction from this address on Robinhood Chain. Its key may still be visible on another chain or through a signed message; this check cannot see those." };
}

function LiveCard({ d }: { d: AddressLive }) {
  const v = verdict(d);
  const priceOf = (sym: string) => d.prices.find((p) => p.symbol === sym);
  const held = d.balances.filter((b) => BigInt(b.amount) > 0n);
  return (
    <div className="panel overflow-hidden" data-testid="address-live">
      <div className="grid gap-3 border-b border-line p-6 md:p-8">
        <span className={`chip w-fit ${v.tone === "lime" ? "chip-lime" : ""}`} data-testid="address-verdict">{v.h}</span>
        <p className="m-0 max-w-[760px] text-[16px] leading-relaxed text-mute">{v.p}</p>
        {d.code === "delegated" ? (
          <p className="m-0 text-[14px] text-mute">EIP-7702 delegated to <a className="mono ulink" href={explorerAddress(d.delegate ?? "")} target="_blank" rel="noreferrer">{shortAddress(d.delegate ?? "")}</a>. A delegated account still signs with its own key, so it is counted as an account, not a contract.</p>
        ) : null}
        {d.exposure ? (
          <p className="m-0 text-[14px] text-mute">
            Proof transaction <a className="mono ulink" href={explorerTx(d.exposure.txHash)} target="_blank" rel="noreferrer">{shortAddress(d.exposure.txHash, 10, 8)}</a> ({TYPE_NAMES[d.exposure.txType] ?? d.exposure.txType}, signed for chain id {d.exposure.chainIdTx}).
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-[1fr_1.3fr] md:p-8">
        <dl className="m-0 grid content-start gap-3 text-[14px]">
          <Item k="Read at">block <a className="ulink" href={explorerBlock(d.block)} target="_blank" rel="noreferrer">{d.block.toLocaleString("en-US")}</a> · {utc(d.blockTime)}</Item>
          <Item k="Nonce">{d.nonce.toLocaleString("en-US")}</Item>
          <Item k="Code">{d.code === "none" ? "none (ordinary account)" : d.code === "delegated" ? "EIP-7702 delegation" : "contract"}</Item>
          <Item k="Proof record">{d.provenAtBlock === null ? "QsecExposureProof not deployed yet" : d.provenAtBlock > 0 ? `block ${d.provenAtBlock.toLocaleString("en-US")}` : "none"}</Item>
          <Item k="Explorer"><a className="ulink" href={explorerAddress(d.address)} target="_blank" rel="noreferrer">open</a></Item>
        </dl>
        <div>
          <p className="eyebrow mb-3">Covered balances now</p>
          {held.length ? (
            <table className="table-x">
              <tbody>
                {held.map((b) => {
                  const p = priceOf(b.symbol);
                  return (
                    <tr key={b.symbol}>
                      <td>{b.symbol}</td>
                      <td className="mono">{amount18(b.amount)}</td>
                      <td className="mono text-mute">{p && p.answer ? usd(usdValue(b.amount, p.answer)) : "no feed"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="m-0 text-mute">No ETH and none of the covered stock tokens at this block.</p>
          )}
          <p className="mt-3 text-[12px] text-dim">USD from the Chainlink feeds on {CHAIN.name}, as last updated{d.prices[0]?.answer ? ` (ETH ${utc(d.prices[0].updatedAt)})` : ""}.</p>
        </div>
      </div>
    </div>
  );
}

function Item({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3">
      <dt className="text-dim">{k}</dt>
      <dd className="m-0 min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function SnapshotCard({ address, idx, live }: { address: string; idx: IndexSummary | null; live: AddressLive }) {
  const [leaf, setLeaf] = useState<LeafAnswer | null>(null);
  const [chainRoot, setChainRoot] = useState<string | null>(null);
  const [steps, setSteps] = useState<{ h: string; ok?: boolean }[]>([]);
  const [shown, setShown] = useState(0);
  const [onChain, setOnChain] = useState<boolean | null>(null);
  const [challenge, setChallenge] = useState<{ reasons: number; provenAt: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const wallet = useWallet();
  const modal = useWalletModal();
  const latest = idx?.latest ?? null;

  useEffect(() => {
    if (!latest) return;
    let dead = false;
    (async () => {
      try {
        const r = await fetch(`/api/snapshot/${latest.id}/leaf?account=${address}`, { cache: "no-store" });
        const b = (await r.json()) as LeafAnswer & { error?: string };
        if (!r.ok) throw new Error(b.error ?? `Request failed (${r.status}).`);
        if (dead) return;
        setLeaf(b);
        // The root is read from QsecIndex directly, not taken from the site's answer.
        const snap = (await read<{ root: string }>({ to: CONTRACTS.index, abi: INDEX_ABI, fn: "snapshot", args: [BigInt(latest.id)] })) as { root: string };
        if (dead) return;
        setChainRoot(snap.root);
        if (b.leaf && b.proof) {
          const l = { account: b.leaf.account as `0x${string}`, kind: b.leaf.kind, nonce: b.leaf.nonce, balances: b.leaf.balances.map((x) => BigInt(x)) };
          let h = leafHash(l);
          const st = [{ h }];
          for (const p of b.proof) {
            h = hashPair(h, p as Hex);
            st.push({ h });
          }
          setSteps(st);
          const ok = await read<boolean>({ to: CONTRACTS.index, abi: INDEX_ABI, fn: "verifyLeaf", args: [BigInt(latest.id), l.account, l.kind, BigInt(l.nonce), l.balances, b.proof as Hex[]] });
          if (!dead) setOnChain(ok);
          if (l.kind === 0) {
            const c = (await read<readonly [number, bigint]>({ to: CONTRACTS.index, abi: INDEX_ABI, fn: "checkChallenge", args: [BigInt(latest.id), l.account, BigInt(l.nonce), l.balances, b.proof as Hex[]] })) as readonly [number, bigint];
            if (!dead) setChallenge({ reasons: Number(c[0]), provenAt: Number(c[1]) });
          }
        }
      } catch (e) {
        if (!dead) setErr(explain(e));
      }
    })();
    return () => {
      dead = true;
    };
  }, [latest, address]);

  useEffect(() => {
    if (!steps.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let i = reduce ? steps.length - 1 : 0;
    const t = setInterval(() => {
      i++;
      setShown(i);
      if (i >= steps.length) clearInterval(t);
    }, 120);
    return () => clearInterval(t);
  }, [steps]);

  if (!indexLive()) {
    return (
      <div className="panel-tight p-6 text-mute" data-testid="address-snapshot">
        Snapshot check: QsecIndex is not deployed yet, so there is no snapshot to compare with. The live reads above come straight from {CHAIN.name}.
      </div>
    );
  }
  if (!latest) return <div className="panel-tight p-6 text-mute" data-testid="address-snapshot">Snapshot check: no snapshot published by the team publisher yet.</div>;

  const finalHash = steps.length ? steps[steps.length - 1].h : null;
  const match = finalHash && chainRoot ? finalHash.toLowerCase() === chainRoot.toLowerCase() : null;
  const sendChallenge = async () => {
    if (!leaf?.leaf || !leaf.proof) return;
    if (!wallet.address) {
      modal.open();
      return;
    }
    try {
      const data = encodeFunctionData({ abi: INDEX_ABI, functionName: "challenge", args: [BigInt(latest.id), leaf.leaf.account as `0x${string}`, BigInt(leaf.leaf.nonce), leaf.leaf.balances.map((x) => BigInt(x)), leaf.proof as Hex[]] });
      setSent(await wallet.sendTransaction({ to: CONTRACTS.index, data }));
    } catch (e) {
      setErr(explain(e));
    }
  };
  return (
    <div className="panel grid gap-5 p-6 md:p-8" data-testid="address-snapshot">
      <div className="flex flex-wrap items-center gap-3">
        <span className="eyebrow">In snapshot #{latest.id}</span>
        <span className="text-[13px] text-mute">block {latest.snapshotBlock.toLocaleString("en-US")}</span>
      </div>
      {err ? <p className="m-0 text-warn">{err}</p> : null}
      {!leaf ? (
        <div className="progress-line" />
      ) : leaf.file !== "ok" ? (
        <p className="m-0 text-warn">The leaf file for this snapshot is {leaf.file === "missing" ? "not available on this site" : "not matching the hash on chain"}, so the leaf cannot be shown.</p>
      ) : !leaf.leaf ? (
        <p className="m-0 text-mute">This address is not in the snapshot: it held none of the covered assets at block {latest.snapshotBlock.toLocaleString("en-US")}, or the publisher had not found it yet.</p>
      ) : (
        <>
          <p className="m-0 text-[16px]">
            Recorded as <span className="text-lime">{KIND_LABEL[leaf.leaf.kind]}</span>, nonce {leaf.leaf.nonce}.
            {live.nonce > leaf.leaf.nonce ? <span className="text-mute"> It has signed again since the snapshot.</span> : null}
          </p>
          <div className="grid gap-1.5 text-[12.5px]" aria-label="Merkle path recomputed in your browser">
            {steps.map((s, i) => (
              <div key={i} className={`mono flex gap-3 transition-opacity duration-200 ${i < shown ? "opacity-100" : "opacity-15"}`}>
                <span className="w-16 shrink-0 text-dim">{i === 0 ? "leaf" : `level ${i}`}</span>
                <span className={i === steps.length - 1 ? (match ? "text-lime" : "text-bad") : "text-mute"}>{s.h}</span>
              </div>
            ))}
            <div className="mono flex gap-3">
              <span className="w-16 shrink-0 text-dim">on chain</span>
              <span>{chainRoot ?? "reading…"}</span>
            </div>
          </div>
          {shown >= steps.length && match !== null ? (
            <p className={`stamp m-0 ${match ? "text-lime" : "text-bad"}`} data-testid="merkle-result">
              {match ? "Recomputed in your browser: equals the root in QsecIndex." : "Recomputed root differs from QsecIndex."} {onChain === null ? "" : onChain ? "QsecIndex.verifyLeaf agrees." : "QsecIndex.verifyLeaf disagrees."}
            </p>
          ) : null}
          {leaf.firstOut ? (
            <p className="m-0 text-[13px] text-mute">
              Earliest outgoing stock token transfer the publisher saw: <a className="ulink" href={explorerTx(leaf.firstOut[1])} target="_blank" rel="noreferrer">block {leaf.firstOut[0].toLocaleString("en-US")}</a>. This is a lead from RPC log data, not a proof: a transfer can also be sent by an approved spender.{" "}
              <Link className="ulink" href={`/prove?tx=${leaf.firstOut[1]}`} data-testid="prove-lead">Check that transaction on the proof page</Link>{" "}
              (if an approved spender sent it, the key recovered there is the spender&apos;s: compare the sender shown there with this address).
            </p>
          ) : null}
          {challenge ? (
            challenge.reasons === 0 ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-lime/40 p-4">
                <span>This leaf says &quot;no key seen&quot; but a proof was recorded at block {challenge.provenAt.toLocaleString("en-US")}, at or before the snapshot. QsecIndex would accept a challenge.</span>
                <button type="button" className="pill pill-lime pill-sm" onClick={sendChallenge} data-testid="send-challenge">
                  {wallet.address ? "Send the challenge" : "Connect a wallet to challenge"}
                </button>
                {sent ? <a className="mono ulink" data-testid="challenge-sent" href={explorerTx(sent)} target="_blank" rel="noreferrer">{shortAddress(sent, 10, 8)}</a> : null}
              </div>
            ) : (
              <p className="m-0 text-[13px] text-dim">
                A challenge would be refused ({challenge.reasons & 4 ? "no proof recorded for this address" : challenge.reasons & 8 ? "the proof came after the snapshot block" : challenge.reasons & 16 ? "already challenged" : "not eligible"}).{" "}
                {challenge.reasons & 4 ? <Link className="ulink" href="/prove">Prove its key</Link> : null}
              </p>
            )
          ) : null}
        </>
      )}
    </div>
  );
}
