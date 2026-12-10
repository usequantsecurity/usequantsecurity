import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { ASSETS } from "@/config/assets";
import { JsonLd } from "@/components/JsonLd";
import { PUBLISHER_TRUST, PUBLISHER_TRUST_TEXT } from "@/config/trust";
import { faqLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/docs",
  title: "How it works | QuantSecurity",
  description: `How QuantSecurity finds accounts on ${CHAIN.name}, classifies them, records snapshots and proofs on chain, and how to rebuild, challenge or run your own publisher.`,
});

const FAQ = [
  { q: "Is a visible public key a problem today?", a: "No. Every account that has signed a transaction on an elliptic-curve chain has a visible public key, and with today's computers that key does not reveal the private key. The concern is a future large quantum computer running Shor's algorithm. Nobody knows when or whether one will exist; QuantSecurity measures exposure, it does not predict a date." },
  { q: "What does post-quantum mean here?", a: "Post-quantum cryptography is the family of signature and key schemes designed to resist quantum computers, such as the ML-DSA standard published by NIST as FIPS 204. Robinhood Chain accounts today use secp256k1 ECDSA. The \"Quant\" in QuantSecurity refers to this, not to trading." },
  { q: "Does \"no key seen\" mean an address is protected?", a: "No. It means no transaction from that address on Robinhood Chain. The same key may have signed on another chain, signed an off-chain message such as a permit, or be held somewhere unsafe. Green in this site means the math checks out, never that funds are protected." },
  { q: "Who runs the index?", a: `The team publisher, a server key the ${BRAND.name} team runs once a day. ${PUBLISHER_TRUST_TEXT}` },
  { q: "Can the team change a published snapshot?", a: "No. QsecIndex has no owner and no edit or delete function. A new snapshot is a new record; old ones stay as they were." },
  { q: "What does it cost to use?", a: "Reading the index, checking an address and running the proof check are free. Recording a proof or a challenge costs only the gas of that transaction. Neither contract takes a fee." },
];

const H = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="h2 m-0 scroll-mt-24" data-reveal>{children}</h2>
);

export default function DocsPage() {
  return (
    <div className="wrap pt-14 md:pt-20">
      <JsonLd data={faqLd(FAQ)} />
      <p className="eyebrow rise">Docs</p>
      <h1 className="display rise mt-4 max-w-[900px]" style={{ ["--d" as string]: "100ms" }}>How the index is built and checked.</h1>
      <div className="mt-14 grid grid-cols-1 gap-16 lg:grid-cols-[220px_1fr]">
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-24 m-0 grid list-none gap-2 p-0 text-[15px] text-mute">
            {[["why", "Why keys"], ["accounts", "Finding accounts"], ["classes", "Classes"], ["snapshot", "Snapshots"], ["proof", "Proofs"], ["challenge", "Challenges"], ["rebuild", "Rebuild"], ["publisher", "Run a publisher"], ["limits", "Limits"], ["faq", "Questions"]].map(([id, t]) => (
              <li key={id}><a className="hover:text-ink" href={`#${id}`}>{t}</a></li>
            ))}
          </ul>
        </nav>
        <div className="grid max-w-[820px] gap-14 text-[16px] leading-relaxed text-mute">
          <section className="grid gap-4">
            <H id="why">Why a visible key matters at all</H>
            <p className="m-0">A {CHAIN.name} address is the last 20 bytes of the keccak256 hash of a secp256k1 public key. Until the account signs, only that hash is public. Each signed transaction lets anyone recover the full public key with ecrecover. Classical computers cannot get from that key to the private key; Shor&apos;s algorithm on a large fault-tolerant quantum computer could. That machine does not exist today, and no date is claimed here.</p>
          </section>
          <section className="grid gap-4">
            <H id="accounts">Finding accounts</H>
            <p className="m-0">The chain has no list of accounts. The publisher builds one from every Transfer event of the {ASSETS.length} covered stock tokens it has scanned (forward to the newest block each run, and backwards into history within a call budget per run), from QsecExposureProof records, and, when a block explorer API key is configured, from holder lists. Only accounts holding ETH or a covered token at the snapshot block become leaves. ETH-only holders that never touched a covered token are not found, which is why ETH coverage is reported as not measurable.</p>
          </section>
          <section className="grid gap-4">
            <H id="classes">Classes</H>
            <ul className="m-0 grid gap-2 pl-5">
              <li><span className="text-ink">Key seen (nonce).</span> Nonce above zero at the snapshot block: the account has sent at least one transaction on {CHAIN.name}.</li>
              <li><span className="text-ink">Key proven.</span> QsecExposureProof recorded the account at or before the snapshot block.</li>
              <li><span className="text-ink">No key seen.</span> Nonce zero and no proof. Not a statement that the key is private everywhere.</li>
              <li><span className="text-ink">Contract.</span> Has code and no private key. An EIP-7702 delegated account (code 0xef0100 + address) still signs with its own key and is classed by its nonce.</li>
            </ul>
          </section>
          <section className="grid gap-4">
            <H id="snapshot">Snapshots</H>
            <p className="m-0">All reads use one block B, a few blocks behind the head, through Multicall3 and plain RPC reads. Each leaf is keccak256(keccak256(abi.encode(account, class, nonce, balances[]))); leaves are sorted and hashed in sorted pairs. QsecIndex stores the root, the keccak256 of the leaf file, the account count, and the totals per asset and class, and emits supplies and the file location. B must be below the current {CHAIN.name} block (read from ArbSys, not the L1 block number) and each publisher&apos;s B must increase.</p>
            <p className="m-0">USD values use only the Chainlink answer read at block B and show the feed&apos;s update time. An asset without a feed shows &quot;no feed&quot;.</p>
          </section>
          <section className="grid gap-4">
            <H id="proof">Proofs</H>
            <p className="m-0">QsecExposureProof takes a raw signed transaction and a 64-byte key. It decodes legacy (with or without EIP-155), EIP-2930, EIP-1559 and EIP-7702 transactions, rebuilds the signed digest, recovers the signer, checks that keccak256(key) gives the signer and that the key is on the curve, and refuses high-s signatures. The first valid proof for an address records the block; later valid transactions for the same address are extra proof events. The transaction&apos;s chain id is stored as &quot;signed for chain id N&quot;; the contract does not claim it was broadcast there. <Link className="ulink" href="/prove">Try it</Link>.</p>
          </section>
          <section className="grid gap-4">
            <H id="challenge">Challenges</H>
            <p className="m-0">A challenge is objective: the leaf must be in the snapshot with class &quot;no key seen&quot;, and QsecExposureProof must have the account proven at or before the snapshot block. QsecIndex checks both and records the challenge once per account and snapshot; the snapshot itself is not edited. There is no bond and no reward. Any challenge the team sends to show this working is labelled as a team test on the evidence page.</p>
          </section>
          <section className="grid gap-4">
            <H id="rebuild">Rebuild a snapshot</H>
            <p className="m-0">To rebuild a snapshot you need an archive node or our published leaf file; the root on chain tells you whether the file was changed. With the leaf file: hash it (keccak256 of the exact bytes) and compare with the hash in the SnapshotPublished event, recompute the tree and compare with the root, and sum the totals. The open source repository does this with <code className="mono">npm run publisher:rebuild -- &lt;snapshot id&gt;</code>. The public RPC keeps only recent state, so re-reading balances at an old block needs an archive node.</p>
          </section>
          <section className="grid gap-4">
            <H id="publisher">Run a publisher</H>
            <p className="m-0">The publisher is open source (publisher/ in the repository). It needs a key file with a little ETH for gas and runs once a day. Its stream is yours: QsecIndex records it under your address and this site lists it apart from the team&apos;s. Running cost is the gas of one publishSnapshot per day plus the RPC reads.</p>
            <p className="m-0" data-testid="publisher-trust">{PUBLISHER_TRUST.depends} {PUBLISHER_TRUST.onChain}</p>
          </section>
          <section className="grid gap-4">
            <H id="limits">Limits</H>
            <ul className="m-0 grid gap-2 pl-5">
              <li>{CHAIN.name} only. Keys visible on other chains, in off-chain signatures (for example permit messages) or in wallets&apos; own logs are not seen.</li>
              <li>Coverage: accounts are found from token transfers and proofs; ETH-only holders can be missed.</li>
              <li>The first transaction that exposed a key is not indexed; the nonce shows that one exists. The earliest outgoing token transfer the publisher saw is shown as a lead, labelled as log data.</li>
              <li>The site depends on the public {CHAIN.name} RPC; when it rate-limits, pages say so.</li>
            </ul>
          </section>
          <section className="grid gap-6">
            <H id="faq">Questions</H>
            {FAQ.map((f) => (
              <details key={f.q} className="panel-tight group p-5" data-reveal>
                <summary className="cursor-pointer list-none text-[17px] text-ink">{f.q}</summary>
                <p className="m-0 mt-3">{f.a}</p>
              </details>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
