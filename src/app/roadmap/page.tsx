import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ path: "/roadmap", title: "Roadmap | QuantSecurity", description: "What runs today and what is planned. Planned items are not built." });

const NOW = [
  "Daily exposure index for ETH and 10 official stock tokens on Robinhood Chain, with a Merkle root of every account in QsecIndex",
  "Live address check with the snapshot leaf recomputed in the browser",
  "QsecExposureProof: on-chain public key recovery from raw signed transactions (legacy, 2930, 1559, 7702)",
  "Snapshot challenges checked by the contract",
  "Open source publisher anyone can run for their own stream",
];
const PLANNED = [
  ["Stage 2", "Proofs from other chains: accept transactions signed on Ethereum and Arbitrum so a key exposed there counts here too."],
  ["Stage 2", "Address notifications: a message when a watched address shows its key for the first time."],
  ["Stage 3", "Index for third-party tokens on Robinhood Chain beyond the official stock tokens."],
  ["Stage 3", "A paid API for bulk queries, priced in $QSEC (Concept)."],
];

export default function Roadmap() {
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">Roadmap</p>
      <h1 className="display rise mt-4 max-w-[860px]">Planned means planned.</h1>
      <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-2">
        <div className="panel p-6 md:p-8" data-reveal>
          <span className="chip chip-lime">runs today</span>
          <ul className="mt-6 grid gap-3 pl-5 text-[16px] text-mute">{NOW.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
        <div className="panel p-6 md:p-8" data-reveal>
          <span className="chip chip-warn">planned, not built</span>
          <ul className="mt-6 grid list-none gap-4 p-0 text-[16px]">
            {PLANNED.map(([s, p]) => (
              <li key={p} className="grid gap-1"><span className="eyebrow">{s}</span><span className="text-mute">{p}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
