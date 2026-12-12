import { BRAND, CHAIN } from "@/config/brand";
import { ASSETS } from "@/config/assets";
import { CONTRACTS, indexLive, proofLive } from "@/config/contracts";
import { PUBLISHER_TRUST_TEXT } from "@/config/trust";
import { snapshotCopy } from "@/config/snapshotcopy";
import { snapshotCounts } from "@/lib/server/snapcount";

// The status line follows the snapshot count in QsecIndex.
export const revalidate = 60;

export async function GET() {
  const status = snapshotCopy(await snapshotCounts()).llmsStatus;
  const c = (ok: boolean, a: string) => (ok ? a : "not deployed yet");
  const body = `# ${BRAND.name}

> ${BRAND.description}

Ticker: ${BRAND.symbol} (token features are a Concept; nothing on the site needs the token). Contract address: ${BRAND.ca}.
Chain: ${CHAIN.name}, chain id ${CHAIN.id}.${BRAND.hasX ? `\nX: ${BRAND.x}` : ""}

## Contracts
- QsecExposureProof: ${c(proofLive(), CONTRACTS.proof)}. submitProof(rawTx, pubKey) records a public key recovered from a raw signed transaction (legacy, 0x01, 0x02, 0x04) once per address; checkProof is the view version.
- QsecIndex: ${c(indexLive(), CONTRACTS.index)}. publishSnapshot records a Merkle root of every covered account, the leaf file hash and totals per asset and class; challenge records a leaf that says "no key seen" for an account proven at or before the snapshot block.
- No owner, admin, fee or balance in either contract.

## Status
${status}

## Who publishes
Snapshots come from the team's publisher, a server key run once a day. ${PUBLISHER_TRUST_TEXT}

## Coverage
ETH and ${ASSETS.length} official stock tokens: ${ASSETS.map((a) => a.symbol).join(", ")}. Classes: key seen (nonce > 0), key proven, no key seen, contract. ETH coverage is not measurable.

## Pages
- ${BRAND.url}/index: latest snapshot and history
- ${BRAND.url}/address/<address>: live status and snapshot leaf
- ${BRAND.url}/prove: recover a key from a transaction, check it with the contract
- ${BRAND.url}/evidence: contracts, roles, tests, heartbeat
- ${BRAND.url}/docs: method and limits

## JSON
- ${BRAND.url}/api/index
- ${BRAND.url}/api/health
- ${BRAND.url}/api/proof
- ${BRAND.url}/api/address/<address>

## Limits
Robinhood Chain only. A key visible elsewhere (other chains, signed messages) is not seen. A visible key is not a loss; nobody knows when a quantum computer able to derive private keys will exist. Nothing here is investment advice.
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
