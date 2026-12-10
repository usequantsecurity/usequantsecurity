import Link from "next/link";
import { CHAIN } from "@/config/brand";
import { ASSETS } from "@/config/assets";
import { IndexBoard } from "@/components/qs/IndexBoard";
import { IndexHistory } from "@/components/qs/IndexHistory";
import { pageMeta } from "@/lib/seo";
import { PUBLISHER_TRUST } from "@/config/trust";

export const metadata = pageMeta({
  path: "/index",
  title: "Exposure index | QuantSecurity",
  description: `Daily snapshots of how much ETH and how many official stock tokens on ${CHAIN.name} sit at addresses with a visible public key, with a Merkle root of every covered account recorded in QsecIndex.`,
});

export default function IndexPage() {
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">Exposure index · {CHAIN.name}</p>
      <h1 className="display rise mt-4 max-w-[980px]" style={{ ["--d" as string]: "100ms" }}>
        Value behind keys anyone can already read.
      </h1>
      <p className="lead rise mt-6 max-w-[820px] text-mute" style={{ ["--d" as string]: "200ms" }}>
        Once a day the team publisher reads every covered account at one {CHAIN.name} block, sorts it into key visible, no key seen or contract, and records the totals with a Merkle root of all covered accounts in QsecIndex. Everything below is read from those records.
      </p>
      <p className="rise mt-4 max-w-[820px] text-[15px] leading-relaxed text-mute" style={{ ["--d" as string]: "260ms" }} data-testid="publisher-trust">
        {PUBLISHER_TRUST.depends} {PUBLISHER_TRUST.onChain} {PUBLISHER_TRUST.join}
      </p>
      <div className="mt-12">
        <IndexBoard />
      </div>
      <div className="mt-16">
        <IndexHistory />
      </div>
      <section className="mt-20 grid grid-cols-1 gap-6 md:grid-cols-3" data-stagger>
        <div className="panel-tight grid content-start gap-3 p-6" data-reveal>
          <h2 className="h3 m-0">What is covered</h2>
          <p className="m-0 text-[15px] leading-relaxed text-mute">
            ETH and {ASSETS.length} official Robinhood stock tokens ({ASSETS.map((a) => a.symbol).join(", ")}), each confirmed on chain by its proxy code hash and beacon. Accounts are found from every Transfer of those tokens the publisher has scanned, from QsecExposureProof records and, when configured, from a block explorer holder list. ETH holders that never touched a covered token cannot be listed from the chain, so ETH coverage is not measurable; token coverage is shown as a share of supply.
          </p>
        </div>
        <div className="panel-tight grid content-start gap-3 p-6" data-reveal>
          <h2 className="h3 m-0">What the classes mean</h2>
          <p className="m-0 text-[15px] leading-relaxed text-mute">
            Key visible: the account has sent at least one transaction on {CHAIN.name} (nonce above zero) or has a proof recorded. No key seen: no transaction from it on {CHAIN.name}; its key may still be public on another chain or through a signed message, which this index cannot see. Contract: has code and no private key. An EIP-7702 delegated account still signs with its own key and counts as an account.
          </p>
        </div>
        <div className="panel-tight grid content-start gap-3 p-6" data-reveal>
          <h2 className="h3 m-0">How to rebuild a snapshot</h2>
          <p className="m-0 text-[15px] leading-relaxed text-mute">
            The publisher writes every leaf to a JSON file whose keccak256 is recorded on chain next to the root. To rebuild a snapshot you need an archive node or this published leaf file; the root on chain tells you whether the file was changed. <code className="mono">npm run publisher:rebuild</code> in the open source repository does the check.
          </p>
          <Link className="ulink w-fit" href="/docs#rebuild">Steps</Link>
        </div>
      </section>
    </div>
  );
}
