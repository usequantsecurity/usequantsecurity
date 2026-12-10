import { BRAND, CHAIN } from "@/config/brand";
import { CONTRACTS, EVIDENCE_TXS, LATE_AFTER_SEC, indexLive, proofLive } from "@/config/contracts";
import { ASSETS, BEACON, PROXY_CODEHASH } from "@/config/assets";
import { CHAIN_CHECK, TESTS } from "@/config/evidence";
import bytecode from "@/lib/contracts/bytecode.json";
import { ok } from "@/lib/server/respond";
import { PROOF_RUNTIME_KECCAK } from "@/lib/contracts/runtime";

export const dynamic = "force-static";

/* Machine-readable evidence: each claim with where to check it. */
export function GET() {
  const b = bytecode as Record<string, { creationSha256: string }>;
  return ok(
    {
      project: BRAND.name,
      chain: { name: CHAIN.name, id: CHAIN.id, explorer: CHAIN.explorer },
      contracts: {
        QsecExposureProof: { address: proofLive() ? CONTRACTS.proof : null, status: proofLive() ? "deployed" : "not deployed yet", creationSha256: b.QsecExposureProof.creationSha256, runtimeKeccak256: PROOF_RUNTIME_KECCAK, deployTx: CONTRACTS.proofTx || null },
        QsecIndex: { address: indexLive() ? CONTRACTS.index : null, status: indexLive() ? "deployed" : "not deployed yet", creationSha256: b.QsecIndex.creationSha256, deployTx: CONTRACTS.indexTx || null },
        admin: "none: no owner, pause, upgrade, fee or balance",
      },
      claims: [
        { claim: "Public keys are recovered from raw signed transactions inside the EVM", check: "QsecExposureProof.checkProof / submitProof; tests in contracts/test" },
        { claim: "Snapshot roots and leaf file hashes are recorded on chain and cannot be edited", check: "QsecIndex SnapshotPublished events; no edit function in the ABI" },
        { claim: "A wrong 'no key seen' leaf can be challenged by anyone", check: "QsecIndex.checkChallenge / challenge" },
        { claim: "Covered tokens are the official stock tokens", check: `proxy code hash ${PROXY_CODEHASH}, beacon ${BEACON}; scripts/check-onchain.mjs` },
      ],
      covered: ASSETS.map((a) => ({ symbol: a.symbol, token: a.token, feed: a.feed })),
      tests: TESTS,
      chainCheck: CHAIN_CHECK,
      heartbeat: { lateAfterSec: LATE_AFTER_SEC, endpoint: "/api/health" },
      evidenceTxs: EVIDENCE_TXS,
      notClaimed: ["that any account is protected or at risk on a given date", "keys visible outside Robinhood Chain", "complete coverage of ETH holders"],
    },
    300,
  );
}
