import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { ASSETS } from "@/config/assets";
import { EXAMPLE_ADDRESS, indexLive, proofLive } from "@/config/contracts";
import { ProveConsole } from "@/components/qs/ProveConsole";
import { IndexBoard } from "@/components/qs/IndexBoard";
import { AddressSearch } from "@/components/qs/AddressSearch";
import { pageMeta, HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";
import { PUBLISHER_TRUST, partStatus } from "@/config/trust";
import { snapshotCopy } from "@/config/snapshotcopy";
import { snapshotCounts } from "@/lib/server/snapcount";

export const metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

// The status chips and two cards follow the snapshot count in QsecIndex; re-rendered at most once a minute.
export const revalidate = 60;

const PARTS = [
  {
    h: "A daily index of who shows a key",
    p: `Every covered account holding ETH or one of ${ASSETS.length} official stock tokens is sorted into: key visible, no key seen, or contract. The totals and a Merkle root of every covered account go into QsecIndex.`,
    href: "/index",
    l: "Read the index",
    part: "index",
  },
  {
    h: "Any address, checked live",
    p: "homeCheckCard",
    href: `/address/${EXAMPLE_ADDRESS}`,
    l: "Check an address",
    part: "check",
  },
  {
    h: "Exposure proofs the contract checks",
    p: "QsecExposureProof rebuilds what a sender signed from the raw transaction, recovers the public key inside the EVM and records it once per address. A key that is not already public cannot be proven.",
    href: "/prove",
    l: "Prove one",
    part: "proof",
  },
  {
    h: "Snapshots anyone can challenge",
    p: "homeChallengeCard",
    href: "/docs#challenge",
    l: "How challenges work",
    part: "challenge",
  },
] as const;

type CopyKey = "homeCheckCard" | "homeChallengeCard";

export default async function Home() {
  const deployed = proofLive() && indexLive();
  const counts = await snapshotCounts();
  const copy = snapshotCopy(counts);
  const text = (p: string) => (p === "homeCheckCard" || p === "homeChallengeCard" ? copy[p as CopyKey] : p);
  return (
    <>
      <div className="border-b border-line bg-coal">
        <div className="wrap flex min-h-12 flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2 text-center text-[14px]">
          <span className={`qs-dot ${deployed ? "bg-lime" : "bg-warn"}`} />
          {deployed ? (
            <span>QsecExposureProof and QsecIndex are live on {CHAIN.name}.</span>
          ) : (
            <span className="text-mute">QsecExposureProof and QsecIndex are not deployed yet. The proof check below already runs their compiled code on a {CHAIN.name} node.</span>
          )}
          <Link className="ulink text-ink" href="/evidence">Evidence</Link>
        </div>
      </div>

      <section className="relative pt-16 md:pt-24">
        <div className="wrap grid justify-items-center text-center">
          <p className="eyebrow rise" style={{ ["--d" as string]: "0ms" }}>Public key exposure index · {CHAIN.name}</p>
          <h1 className="display rise mt-5 max-w-[980px]" style={{ ["--d" as string]: "120ms" }}>
            {BRAND.slogan}
          </h1>
          <p className="lead rise mt-6 max-w-[720px] text-mute" style={{ ["--d" as string]: "240ms" }}>
            {BRAND.tagline}
          </p>
          <div className="rise mt-9 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row" style={{ ["--d" as string]: "360ms" }}>
            <Link className="pill pill-white min-w-[200px]" href={`/address/${EXAMPLE_ADDRESS}`} data-testid="hero-check">
              Check an address
            </Link>
            <Link className="pill pill-line min-w-[200px]" href="/index">
              Read the index
            </Link>
          </div>
        </div>
        <div className="glow-panel mt-14 pb-16 md:mt-20 md:pb-24">
          <div className="wrap relative z-10 max-w-[1040px] rise" style={{ ["--d" as string]: "480ms" }}>
            <ProveConsole compact />
          </div>
        </div>
      </section>

      <section className="wrap mt-28 md:mt-36">
        <p className="eyebrow" data-reveal>{deployed ? "What runs today" : "What it does · contracts not deployed yet"}</p>
        <h2 className="display mt-4 max-w-[900px]" data-reveal>
          An address shows only a hash of its key, until it signs once.
        </h2>
        <p className="lead mt-6 max-w-[760px] text-mute" data-reveal>
          After the first transaction, anyone can recover the full public key from the signature. That is normal and harmless with today&apos;s computers. A large enough quantum computer could, in theory, turn a visible key into the private key. QuantSecurity measures how much value sits behind visible keys on {CHAIN.name}; it does not predict when that becomes possible.
        </p>
        <div className="mt-16 grid grid-cols-1 gap-x-10 gap-y-14 md:grid-cols-2 xl:grid-cols-4" data-stagger>
          {PARTS.map((p) => {
            const st = partStatus(p.part, counts);
            return (
            <div key={p.h} className="grid content-start gap-4" data-reveal>
              <span className={`chip w-fit ${st.live ? "chip-lime" : "chip-warn"}`} data-testid={`status-${p.part}`}>{st.label}</span>
              <h3 className="h3 m-0">{p.h}</h3>
              <p className="m-0 text-[16px] leading-relaxed text-mute" data-testid={`part-${p.part}`}>{text(p.p)}</p>
              <Link className="ulink w-fit text-[16px]" href={p.href}>
                {p.l}
              </Link>
            </div>
            );
          })}
        </div>
      </section>

      <section className="wrap mt-28 md:mt-36">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow" data-reveal>Latest snapshot</p>
            <h2 className="h2 mt-3" data-reveal>The index, from QsecIndex</h2>
          </div>
          <Link className="ulink" href="/index">Full index and history</Link>
        </div>
        <p className="mb-8 max-w-[860px] text-[14px] leading-relaxed text-mute" data-reveal data-testid="publisher-trust">
          {PUBLISHER_TRUST.depends} {PUBLISHER_TRUST.onChain} {PUBLISHER_TRUST.join}
        </p>
        <IndexBoard compact />
      </section>

      <section className="wrap mt-28 grid grid-cols-1 gap-10 md:mt-36 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div data-reveal>
          <p className="eyebrow">Check an address</p>
          <h2 className="h2 mt-3">See what the chain already shows about any account.</h2>
          <p className="mt-5 text-[16px] leading-relaxed text-mute" data-testid="check-section">{copy.homeCheckSection}</p>
        </div>
        <div className="panel p-5 md:p-7" data-reveal>
          <AddressSearch />
        </div>
      </section>

      <section className="mt-28 md:mt-36">
        <div className="band px-6 py-16 text-center md:py-24">
          <h2 className="display mx-auto max-w-[880px] text-black">Recover a real public key from a real transaction, then ask the contract.</h2>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <Link className="pill pill-dark min-w-[200px]" href="/prove">Prove one now</Link>
            <Link className="pill min-w-[200px] border border-black/80 text-black hover:bg-black/5" href="/docs">How it works</Link>
          </div>
          <p className="mx-auto mt-6 max-w-[620px] text-[13px] text-black/70">
            Green means the math checks out. It is not a statement that any account is or is not protected.
          </p>
        </div>
      </section>
    </>
  );
}
