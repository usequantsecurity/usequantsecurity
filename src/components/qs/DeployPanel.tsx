"use client";

import { useState } from "react";
import { encodeAbiParameters, sha256, type Hex } from "viem";
import { CHAIN, explorerAddress, explorerTx } from "@/config/brand";
import bytecode from "@/lib/contracts/bytecode.json";
import { explain, waitForReceipt } from "@/lib/client";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

type Done = { address: string; tx: string; block: number };
const B = bytecode as Record<string, { creation: Hex }>;

/* Deploys the two contracts from the connected wallet and prints the config block. Shows sha256 of each creation code. */
export function DeployPanel({ proofSha, indexSha }: { proofSha: string; indexSha: string }) {
  const wallet = useWallet();
  const modal = useWalletModal();
  const [proof, setProof] = useState<Done | null>(null);
  const [index, setIndex] = useState<Done | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const localProofSha = sha256(B.QsecExposureProof.creation).slice(2);
  const localIndexSha = sha256(B.QsecIndex.creation).slice(2);

  const deploy = async (which: "proof" | "index") => {
    setErr(null);
    if (!wallet.address) return modal.open();
    try {
      setBusy(`Deploying ${which === "proof" ? "QsecExposureProof" : "QsecIndex"}`);
      const data = which === "proof" ? B.QsecExposureProof.creation : (`${B.QsecIndex.creation}${encodeAbiParameters([{ type: "address" }], [proof!.address as `0x${string}`]).slice(2)}` as Hex);
      const tx = await wallet.sendTransaction({ data });
      setBusy("Waiting for the receipt");
      const r = await waitForReceipt(tx, 300_000);
      if (!r.ok || !r.contractAddress) throw new Error("The deployment reverted.");
      const d = { address: r.contractAddress, tx, block: r.blockNumber };
      if (which === "proof") setProof(d);
      else setIndex(d);
    } catch (e) {
      setErr(explain(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6" data-testid="deploy-panel">
      <div className="panel grid gap-3 p-6 text-[14px]">
        <span>QsecExposureProof creation code sha256 <span className="mono text-mute">{proofSha}</span> {localProofSha === proofSha ? <span className="chip chip-lime">matches bundle</span> : <span className="chip chip-bad">bundle differs</span>}</span>
        <span>QsecIndex creation code sha256 <span className="mono text-mute">{indexSha}</span> {localIndexSha === indexSha ? <span className="chip chip-lime">matches bundle</span> : <span className="chip chip-bad">bundle differs</span>}</span>
        <span className="text-mute">Wallet: {wallet.address ?? "not connected"} · network {wallet.chainId ?? "—"} (needs {CHAIN.id})</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="pill pill-lime" disabled={!!busy || !!proof} onClick={() => deploy("proof")} data-testid="deploy-proof">1. Deploy QsecExposureProof</button>
        <button type="button" className="pill pill-white" disabled={!!busy || !proof || !!index} onClick={() => deploy("index")} data-testid="deploy-index">2. Deploy QsecIndex</button>
      </div>
      {busy ? <div className="grid gap-2"><div className="progress-line" /><span className="text-mute">{busy}…</span></div> : null}
      {err ? <p className="text-bad">{err}</p> : null}
      {[["QsecExposureProof", proof], ["QsecIndex", index]].map(([n, d]) =>
        d ? (
          <p key={n as string} className="m-0 text-[14px]">
            {n as string}: <a className="mono ulink" href={explorerAddress((d as Done).address)} target="_blank" rel="noreferrer">{(d as Done).address}</a> · <a className="ulink" href={explorerTx((d as Done).tx)} target="_blank" rel="noreferrer">tx</a> · block {(d as Done).block}
          </p>
        ) : null,
      )}
      {proof && index ? (
        <pre className="panel-tight mono overflow-x-auto p-5 text-[12.5px]" data-testid="deploy-config">{`const DEPLOYED = {
  proof: "${proof.address}",
  index: "${index.address}",
  deployBlock: ${Math.min(proof.block, index.block)},
  proofTx: "${proof.tx}",
  indexTx: "${index.tx}",
};`}</pre>
      ) : null}
    </div>
  );
}
