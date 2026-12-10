"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { CHAIN, explorerAddress, explorerBlock, explorerTx, shortAddress } from "@/config/brand";
import { proofLive } from "@/config/contracts";
import { explain } from "@/lib/client";
import { checkProofCall, STATUS_TEXT, submitProofData, type CheckAnswer } from "@/lib/proofcall";
import { recoverFromRaw, TYPE_NAMES, type RecoveredKey } from "@/lib/txcodec";
import type { LatestTx, RawTx } from "@/lib/types";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { Scramble } from "@/components/qs/Scramble";

type Run = { tx: RawTx; block?: number; key: RecoveredKey; answer: CheckAnswer | null; answerError: string | null };

/*
 * "Prove one now": takes a real signed transaction (the newest ones on Robinhood Chain, or a hash the visitor pastes),
 * rebuilds its raw bytes, recovers the sender's public key in this browser, then asks QsecExposureProof.checkProof the same
 * question through eth_call. No wallet needed. With a wallet and a deployed contract, the visitor can record it on chain.
 */
export function ProveConsole({ compact = false, initialHash = "" }: { compact?: boolean; initialHash?: string }) {
  const [hash, setHash] = useState(initialHash);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [sent, setSent] = useState<{ hash: string } | null>(null);
  const wallet = useWallet();
  const modal = useWalletModal();

  const go = useCallback(async (which: "latest" | "hash", given?: string) => {
    setError(null);
    setSent(null);
    setRun(null);
    try {
      setBusy("Fetching a signed transaction from Robinhood Chain");
      let tx: RawTx;
      let block: number | undefined;
      if (which === "latest") {
        const r = await fetch("/api/latest-tx", { cache: "no-store" });
        const b = (await r.json()) as LatestTx & { error?: string };
        if (!r.ok) throw new Error(b.error ?? `Request failed (${r.status}).`);
        tx = b.tx;
        block = b.block;
      } else {
        const h = (given ?? hash).trim();
        if (!/^0x[0-9a-fA-F]{64}$/.test(h)) throw new Error("A transaction hash is 0x followed by 64 hex characters.");
        const r = await fetch(`/api/tx/${h}`, { cache: "no-store" });
        const b = (await r.json()) as RawTx & { error?: string };
        if (!r.ok) throw new Error(b.error ?? `Request failed (${r.status}).`);
        tx = b;
      }
      setBusy("Recovering the public key in your browser");
      const key = await recoverFromRaw(tx.raw as Hex);
      if (key.rawHash.toLowerCase() !== tx.hash.toLowerCase()) throw new Error("The raw bytes do not hash to the transaction hash; nothing is shown.");
      setRun({ tx, block, key, answer: null, answerError: null });
      setBusy("Asking QsecExposureProof.checkProof on Robinhood Chain");
      try {
        const answer = await checkProofCall(tx.raw as Hex, key.pubKey);
        setRun({ tx, block, key, answer, answerError: null });
      } catch (e) {
        setRun({ tx, block, key, answer: null, answerError: explain(e) });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, [hash]);

  // /prove?tx=<hash> (linked from an address page) fills the field and runs the check once.
  const started = useRef(false);
  useEffect(() => {
    if (compact || started.current) return;
    const tx = new URLSearchParams(window.location.search).get("tx") ?? "";
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) return;
    started.current = true;
    queueMicrotask(() => {
      setHash(tx);
      void go("hash", tx);
    });
  }, [compact, go]);

  const submit = async () => {
    if (!run) return;
    if (!wallet.address) {
      modal.open();
      return;
    }
    setError(null);
    try {
      setBusy("Waiting for your wallet");
      const h = await wallet.sendTransaction({ to: run.answer?.target, data: submitProofData(run.tx.raw as Hex, run.key.pubKey) });
      setSent({ hash: h });
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const match = run ? run.key.address.toLowerCase() === run.tx.from.toLowerCase() : false;
  return (
    <div className={`panel overflow-hidden text-left ${compact ? "" : "shadow-[0_40px_120px_rgba(0,0,0,.55)]"}`} data-testid="prove-console">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-lime/70" />
        <span className="ml-3 truncate text-[13px] text-mute">exposure check · {CHAIN.name} {CHAIN.id}</span>
      </div>
      <div className="grid gap-5 p-5 md:p-7">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="pill pill-lime" onClick={() => go("latest")} disabled={busy !== null} data-testid="prove-now">
            Prove one now
          </button>
          <span className="text-[14px] text-mute">Takes a real transaction from the newest blocks. No wallet needed.</span>
        </div>
        {!compact ? (
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              go("hash");
            }}
          >
            <label className="sr-only" htmlFor="txhash">Transaction hash</label>
            <input id="txhash" className="field" placeholder="or paste any Robinhood Chain transaction hash (0x…)" value={hash} onChange={(e) => setHash(e.target.value)} spellCheck={false} autoComplete="off" data-testid="tx-input" />
            <button type="submit" className="pill pill-line shrink-0" disabled={busy !== null}>Check this one</button>
          </form>
        ) : null}
        {busy ? (
          <div className="grid gap-2" aria-live="polite">
            <div className="progress-line" />
            <span className="text-[13px] text-mute">{busy}…</span>
          </div>
        ) : null}
        {error ? <p className="m-0 rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-[14px] text-bad" role="alert">{error}</p> : null}
        {run ? (
          <div className="grid gap-4 text-[14px]" data-testid="prove-result">
            <Row k="Transaction">
              <a className="mono ulink-grow ulink" href={explorerTx(run.tx.hash)} target="_blank" rel="noreferrer">{shortAddress(run.tx.hash, 10, 8)}</a>
              <span className="ml-2 chip">{TYPE_NAMES[run.tx.type] ?? `type ${run.tx.type}`}</span>
              {run.tx.blockNumber ? (
                <a className="ml-2 text-mute hover:text-ink" href={explorerBlock(run.tx.blockNumber)} target="_blank" rel="noreferrer">block {run.tx.blockNumber.toLocaleString("en-US")}</a>
              ) : null}
            </Row>
            <Row k="Raw bytes">
              <span className="text-mute">rebuilt from the RPC fields; keccak256 equals the hash </span>
              <span className="chip chip-lime">match</span>
            </Row>
            <Row k="Public key (recovered here)">
              <span className="mono block text-[12.5px] leading-relaxed text-lime">
                <Scramble value={`04${run.key.pubKey.slice(2)}`} />
              </span>
            </Row>
            <Row k="Address from that key">
              <a className="mono ulink-grow ulink" href={explorerAddress(run.key.address)} target="_blank" rel="noreferrer">{run.key.address}</a>
              <span className={`ml-2 chip ${match ? "chip-lime" : "chip-bad"}`}>{match ? "equals the sender" : "differs from the sender"}</span>
            </Row>
            <Row k="Contract answer">
              {run.answer ? (
                <span className="stamp grid gap-1">
                  <span>
                    checkProof → signer <span className="mono">{shortAddress(run.answer.signer)}</span>, chain id {run.answer.chainIdTx}, {TYPE_NAMES[run.answer.txType]}
                  </span>
                  <span className={run.answer.status === 3 ? "text-bad" : "text-lime"}>{STATUS_TEXT[run.answer.status] ?? `status ${run.answer.status}`}</span>
                  <span className="text-[12.5px] text-dim">
                    {run.answer.where === "deployed"
                      ? "Answered by the deployed QsecExposureProof."
                      : "QsecExposureProof is not deployed yet: a Robinhood Chain node ran its compiled code through eth_call with a state override. Nothing was stored."}
                  </span>
                  <span className="text-[12.5px] text-dim [overflow-wrap:anywhere]" data-testid="code-hash">
                    {run.answer.where === "deployed" ? "Deployed code keccak256 " : "Code run keccak256 "}
                    <span className="mono text-mute">{run.answer.codeHash}</span>
                    {run.answer.where === "deployed"
                      ? run.answer.codeMatchesBuild
                        ? " · equals this site's build."
                        : " · differs from this site's build."
                      : ". Once deployed, keccak256(eth_getCode(QsecExposureProof)) must equal it."}
                  </span>
                </span>
              ) : run.answerError ? (
                <span className="text-warn">{run.answerError}</span>
              ) : (
                <span className="text-mute">asking…</span>
              )}
            </Row>
            {run.answer && run.answer.status === 0 ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                {proofLive() ? (
                  <button type="button" className="pill pill-white pill-sm" onClick={submit} disabled={busy !== null} data-testid="submit-proof">
                    {wallet.address ? "Record this proof on chain" : "Connect a wallet to record it"}
                  </button>
                ) : (
                  <span className="text-[13px] text-mute">Recording on chain opens once QsecExposureProof is deployed (not deployed yet).</span>
                )}
                <span className="text-[13px] text-dim">You pay the gas. The contract checks everything again; it holds no funds.</span>
              </div>
            ) : null}
            {sent ? (
              <p className="m-0 text-[14px]">
                Sent: <a className="mono ulink" href={explorerTx(sent.hash)} target="_blank" rel="noreferrer">{shortAddress(sent.hash, 10, 8)}</a>.{" "}
                <Link className="ulink" href={`/address/${run.key.address}`}>See the address</Link>
              </p>
            ) : null}
            <p className="m-0 text-[13px] text-dim">
              A visible public key is how every account on an elliptic-curve chain works after it signs; it is not a loss and not a hack. The concern is a future quantum computer able to derive a private key from it. Nobody knows when or if that arrives.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-[190px_1fr] sm:gap-4">
      <span className="text-[12px] uppercase tracking-[0.06em] text-dim">{k}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}
