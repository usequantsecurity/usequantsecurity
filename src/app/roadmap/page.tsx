import { BRAND } from "@/config/brand";
import { partStatus } from "@/config/trust";
import { pageMeta } from "@/lib/seo";
import { snapshotCounts } from "@/lib/server/snapcount";

export const metadata = pageMeta({ path: "/roadmap", title: "Roadmap | QuantSecurity", description: "What runs today, what is deployed but not running yet, and what is planned. Planned items are not built." });

// Each line's status follows the deploy flags in src/config/contracts.ts and the snapshot count in QsecIndex.
export const revalidate = 60;

const NOW = [
  ["check", "Live address check: nonce, code, EIP-7702 delegation, ETH and 10 stock token balances, USD from Chainlink"],
  ["proof", "QsecExposureProof: on-chain public key recovery from raw signed transactions (legacy, 2930, 1559, 7702)"],
  ["index", "Daily exposure index for ETH and 10 official stock tokens on Robinhood Chain, with a Merkle root of every covered account in QsecIndex, and each address's leaf recomputed in the browser"],
  ["challenge", "Snapshot challenges checked by the contract"],
  ["publisher", "Open source publisher anyone can run for their own stream"],
] as const;
const PLANNED = [
  ["Stage 2", "Proofs from other chains: accept transactions signed on Ethereum and Arbitrum so a key exposed there counts here too."],
  ["Stage 2", "Address notifications: a message when a watched address shows its key for the first time."],
  ["Stage 3", "Index for third-party tokens on Robinhood Chain beyond the official stock tokens."],
  ["Stage 3", `A paid API for bulk queries, priced in ${BRAND.symbol} (Concept).`],
];

export default async function Roadmap() {
  const counts = await snapshotCounts();
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">Roadmap</p>
      <h1 className="display rise mt-4 max-w-[860px]">Planned means planned.</h1>
      <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-2">
        <div className="panel p-6 md:p-8" data-reveal>
          <span className="chip">today</span>
          <ul className="mt-6 grid list-none gap-5 p-0 text-[16px]">
            {NOW.map(([part, text]) => {
              const st = partStatus(part, counts);
              return (
                <li key={part} className="grid gap-1.5" data-testid={`roadmap-${part}`}>
                  <span className={`chip w-fit ${st.live ? "chip-lime" : "chip-warn"}`}>{st.label}</span>
                  <span className="text-mute">{text}</span>
                  {st.note ? <span className="text-[13px] text-dim">{st.note}</span> : null}
                </li>
              );
            })}
          </ul>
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
