import { BRAND, CHAIN, TOKEN, buyUrl, chartUrl, explorerToken } from "@/config/brand";
import { CaPill } from "@/components/site/CaPill";
import { TILE_V } from "@/components/site/Mark";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} | QuantSecurity`,
  description: `${BRAND.symbol}, the ${BRAND.name} token on ${CHAIN.name}. The index, address checks and proofs are free and never need it. Token features are a Concept.`,
});

const FEATURES = [
  ["CSV export of the historical index", `Download past snapshots as CSV, paid in ${BRAND.symbol}.`],
  ["Address watch list", `A saved list of addresses with their status over time, paid in ${BRAND.symbol}.`],
];

export default function TokenPage() {
  const live = TOKEN.isLive;
  const chart = chartUrl(BRAND.ca);
  return (
    <div className="wrap pt-14 md:pt-20">
      <div className="rise flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size brand tile */}
        <img src={`/brand/mark-tile.webp?v=${TILE_V}`} alt={`${BRAND.symbol} logo`} width={56} height={56} className="rounded-2xl border border-line" />
        <p className="eyebrow">Token</p>
      </div>
      <h1 className="display rise mt-4 max-w-[900px]">{BRAND.symbol}, the {BRAND.name} token.</h1>
      <p className="lead rise mt-6 max-w-[760px] text-mute">
        {live ? `Live on ${CHAIN.name}.` : `Not launched yet. The address below is the only one that will be used; until it is filled in, any token claiming to be ${BRAND.ticker} is not ours.`} The index, address checks, proof checks, proof submissions and challenges are free and will stay free. Nothing on this site needs the token.
      </p>
      <div className="mt-10 max-w-[640px]">
        <CaPill testid="token-ca" />
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <a className="pill pill-lime" href={buyUrl()} target="_blank" rel="noreferrer">{live ? "Buy on the launchpad" : "Launchpad: at launch"}</a>
        {live && chart ? <a className="pill pill-line" href={chart} target="_blank" rel="noreferrer">Chart on DEXTools</a> : null}
        {live ? <a className="pill pill-line" href={explorerToken(BRAND.ca)} target="_blank" rel="noreferrer">Explorer</a> : null}
      </div>
      <section className="mt-20">
        <div className="flex items-center gap-3">
          <h2 className="h2 m-0">Token features</h2>
          <span className="chip chip-warn">Concept</span>
        </div>
        <p className="mt-4 max-w-[760px] text-mute">Ideas, not built. They would add paid conveniences on top of the free index; they would not gate anything that is free today.</p>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {FEATURES.map(([h, p]) => (
            <div key={h} className="panel-tight grid gap-2 p-6" data-reveal>
              <span className="text-[18px]">{h}</span>
              <span className="text-mute">{p}</span>
              <span className="text-[13px] text-dim">Concept, not built.</span>
            </div>
          ))}
        </div>
        <p className="mt-10 max-w-[760px] text-[14px] text-dim">
          {BRAND.symbol} carries no claim on any revenue, asset or account. Nothing here is investment advice, and no price or return is promised. We do not send direct messages first.
        </p>
      </section>
    </div>
  );
}
