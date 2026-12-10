import { notFound } from "next/navigation";
import Link from "next/link";
import { CHAIN, explorerAddress } from "@/config/brand";
import { AddressView } from "@/components/qs/AddressView";
import { AddressSearch } from "@/components/qs/AddressSearch";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ a: string }> }) {
  const { a } = await params;
  return pageMeta({ path: `/address/${a.toLowerCase()}`, title: `${a.slice(0, 6)}…${a.slice(-4)} | QuantSecurity`, description: `Public key exposure status of ${a} on ${CHAIN.name}, read live from the chain.`, noindex: true });
}

export default async function AddressPage({ params }: { params: Promise<{ a: string }> }) {
  const { a } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) notFound();
  const address = a.toLowerCase();
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">Address check · {CHAIN.name}</p>
      <h1 className="h2 rise mono mt-4 [overflow-wrap:anywhere]" style={{ ["--d" as string]: "100ms" }}>{address}</h1>
      <p className="mt-3 text-[14px] text-mute">
        <a className="ulink" href={explorerAddress(address)} target="_blank" rel="noreferrer">Explorer</a> · <Link className="ulink" href="/prove">Paste one of its transaction hashes on the proof page</Link>
      </p>
      <div className="mt-10">
        <AddressView address={address} />
      </div>
      <div className="panel mt-12 p-5 md:p-7">
        <AddressSearch initial="" cta="Check another" />
      </div>
    </div>
  );
}
