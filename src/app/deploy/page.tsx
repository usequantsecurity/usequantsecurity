import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import bytecode from "@/lib/contracts/bytecode.json";
import { DeployPanel } from "@/components/qs/DeployPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Deploy (local)", robots: { index: false, follow: false } };

// Owner tool, local only: on any public host this route is a 404.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export default async function DeployPage() {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOST.test(host)) notFound();
  const b = bytecode as Record<string, { creation: string; creationSha256: string }>;
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow">Owner tool · localhost only</p>
      <h1 className="h2 mt-3">Deploy QsecExposureProof, then QsecIndex</h1>
      <p className="mt-4 max-w-[760px] text-mute">
        Both contracts have no constructor owner, no admin and hold nothing. Deploy from any funded wallet; the deployer gets no power. QsecIndex takes the QsecExposureProof address as its only constructor argument. After both land, copy the block below into src/config/contracts.ts, run <code className="mono">npm run verify-deployment</code> and the explorer verification kit, then remove this page.
      </p>
      <div className="mt-8">
        <DeployPanel proofSha={b.QsecExposureProof.creationSha256} indexSha={b.QsecIndex.creationSha256} />
      </div>
    </div>
  );
}
