import { CHAIN, explorerAddress, explorerTx } from "@/config/brand";
import { CONTRACTS, EVIDENCE_TXS, indexLive, proofLive } from "@/config/contracts";
import { CHAIN_CHECK, TESTS } from "@/config/evidence";
import bytecode from "@/lib/contracts/bytecode.json";
import { PROOF_RUNTIME_KECCAK } from "@/lib/contracts/runtime";
import { EvidenceLive } from "@/components/qs/EvidenceLive";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/evidence",
  title: "Evidence | QuantSecurity",
  description: "Contracts, roles and their powers, creation code hashes, tests, chain reads and the publisher's heartbeat, each with how to check it yourself.",
});

const B = bytecode as Record<string, { creation: string; creationSha256: string }>;

const ROLES = [
  ["Anyone (submitter)", "Can call QsecExposureProof.submitProof with a raw signed transaction and a key. The contract checks everything; a wrong key, a reused transaction or a malformed encoding is refused. Pays gas only."],
  ["Any publisher", "Can call QsecIndex.publishSnapshot for its own stream (block numbers must increase per publisher and be below the current Robinhood Chain block). It cannot change or delete anything recorded before, its own or anyone else's."],
  ["Team publisher", "A server key the team runs once a day. Same powers as any publisher; the site shows its stream by default and says so. It holds only gas."],
  ["Anyone (challenger)", "Can call QsecIndex.challenge when a leaf says \"no key seen\" but QsecExposureProof recorded the account at or before the snapshot block. The contract checks the Merkle proof and the block; no bond is posted and nothing is paid out."],
  ["Owner / admin", "None. Neither contract has an owner, pause, upgrade path, fee or balance. Nothing can be withdrawn because nothing is held."],
];

export default function EvidencePage() {
  const live = proofLive() && indexLive();
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">Evidence</p>
      <h1 className="display rise mt-4 max-w-[900px]" style={{ ["--d" as string]: "100ms" }}>Every claim, with the place to check it.</h1>

      <section className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {[
          { name: "QsecExposureProof", addr: CONTRACTS.proof, tx: CONTRACTS.proofTx, ok: proofLive() },
          { name: "QsecIndex", addr: CONTRACTS.index, tx: CONTRACTS.indexTx, ok: indexLive() },
        ].map((c) => (
          <div key={c.name} className="panel grid min-w-0 content-start gap-3 p-6 [overflow-wrap:anywhere]" data-reveal data-testid={`contract-${c.name}`}>
            <div className="flex items-center gap-3">
              <h2 className="h3 m-0">{c.name}</h2>
              <span className={`chip ${c.ok ? "chip-lime" : "chip-warn"}`}>{c.ok ? "live" : "not deployed yet"}</span>
            </div>
            {c.ok ? (
              <p className="m-0 text-[14px]">
                <a className="mono ulink" href={explorerAddress(c.addr)} target="_blank" rel="noreferrer">{c.addr}</a>
                {c.tx ? <> · <a className="ulink" href={explorerTx(c.tx)} target="_blank" rel="noreferrer">deploy tx</a></> : null}
              </p>
            ) : (
              <p className="m-0 text-[14px] text-mute">The owner deploys it from the local deploy tool; this page fills in from src/config/contracts.ts.</p>
            )}
            <p className="m-0 text-[13px] text-dim">
              Creation code {(B[c.name].creation.length / 2 - 1).toLocaleString("en-US")} bytes, sha256 <span className="mono">{B[c.name].creationSha256}</span>. <code className="mono">npm run verify-deployment</code> compares the deployed code with the build.
              {c.name === "QsecExposureProof" ? (
                <>
                  {" "}Runtime code keccak256 <span className="mono [overflow-wrap:anywhere]" data-testid="runtime-keccak">{PROOF_RUNTIME_KECCAK}</span>: the code the proof check runs, and what keccak256(eth_getCode) of the deployed contract must equal.
                </>
              ) : null}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-16">
        <h2 className="h2 m-0" data-reveal>Roles and their powers</h2>
        <div className="mt-8 grid gap-4">
          {ROLES.map(([r, p]) => (
            <div key={r} className="panel-tight grid grid-cols-1 gap-2 p-5 md:grid-cols-[240px_1fr] md:gap-6" data-reveal>
              <span className="font-normal">{r}</span>
              <span className="text-[15px] leading-relaxed text-mute">{p}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="panel grid min-w-0 content-start gap-3 p-6 [overflow-wrap:anywhere]" data-reveal>
          <h2 className="h3 m-0">Tests ({TESTS.date})</h2>
          <p className="m-0 text-[15px] text-mute">
            Foundry: {TESTS.forge.total} passing, {TESTS.forge.fork} of them against a fork of {CHAIN.name} with real transactions. {TESTS.forge.suites.join(", ")}. Includes digest vectors that match viem for every supported type, tampered bytes, wrong chain id, high-s, malformed RLP, unsupported types, fuzzing and invariants (no funds, one proof per address, totals per snapshot).
          </p>
          {TESTS.npm.total ? <p className="m-0 text-[15px] text-mute">Site and publisher: {TESTS.npm.total} passing ({TESTS.npm.files.join(", ")}).</p> : null}
          {TESTS.e2e.total ? <p className="m-0 text-[15px] text-mute">End to end on a local chain with id {CHAIN.id}: {TESTS.e2e.total} checks. {TESTS.e2e.note}</p> : null}
        </div>
        <div className="panel grid min-w-0 content-start gap-3 p-6 [overflow-wrap:anywhere]" data-reveal>
          <h2 className="h3 m-0">Chain reads ({CHAIN_CHECK.date})</h2>
          <ul className="m-0 grid gap-2 pl-5 text-[15px] text-mute">
            {CHAIN_CHECK.items.map((i) => <li key={i}>{i}</li>)}
          </ul>
          <p className="m-0 text-[13px] text-dim">At block {CHAIN_CHECK.head.toLocaleString("en-US")}. Re-run with <code className="mono">node scripts/check-onchain.mjs</code>.</p>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="h2 m-0" data-reveal>Live</h2>
        <div className="mt-8">
          <EvidenceLive />
        </div>
      </section>

      <section className="mt-16">
        <h2 className="h2 m-0" data-reveal>Transactions and gas</h2>
        {live ? (
          EVIDENCE_TXS.length ? (
            <div className="mt-6">
              <EvidenceLive txs={EVIDENCE_TXS} />
            </div>
          ) : (
            <p className="mt-6 text-mute">No team transaction listed yet. Gas figures appear here from real receipts only.</p>
          )
        ) : (
          <p className="mt-6 max-w-[760px] text-mute">
            Not deployed yet, so no gas figure is shown. Gas is measured from real receipts after deployment, never from tests.
          </p>
        )}
      </section>
    </div>
  );
}
