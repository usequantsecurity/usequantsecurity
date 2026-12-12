import { CHAIN } from "@/config/brand";
import { AddressSearch } from "@/components/qs/AddressSearch";
import { pageMeta } from "@/lib/seo";
import { snapshotCopy } from "@/config/snapshotcopy";
import { snapshotCounts } from "@/lib/server/snapcount";

export const metadata = pageMeta({ path: "/address", title: "Check an address | QuantSecurity", description: `Check whether an address on ${CHAIN.name} has a visible public key, what it holds, and, once a snapshot exists, its leaf in the latest snapshot.` });

// The subtitle follows the snapshot count in QsecIndex.
export const revalidate = 60;

export default async function AddressIndex() {
  const copy = snapshotCopy(await snapshotCounts());
  return (
    <div className="wrap grid justify-items-center pt-14 text-center md:pt-24">
      <p className="eyebrow rise">Address check · {CHAIN.name}</p>
      <h1 className="display rise mt-4 max-w-[860px]" style={{ ["--d" as string]: "100ms" }}>Has this address shown its key?</h1>
      <p className="lead rise mt-6 max-w-[700px] text-mute" style={{ ["--d" as string]: "200ms" }}>
        Live reads from {CHAIN.name}: {copy.addressLead}
      </p>
      <div className="panel rise mt-10 w-full max-w-[860px] p-5 text-left md:p-7" style={{ ["--d" as string]: "300ms" }}>
        <AddressSearch />
      </div>
    </div>
  );
}
