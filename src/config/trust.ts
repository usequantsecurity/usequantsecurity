import { TEAM_PUBLISHER, indexLive, proofLive } from "@/config/contracts";
import { NO_SNAPSHOT_YET, type SnapshotCounts } from "@/config/snapshotcopy";

/*
 * What a visitor has to trust, said once and reused on /index, /docs, the home page and llms.txt (README carries the same
 * text). While the team's publisher is the only one, the numbers depend on it; the contract can only refute one kind of leaf.
 */
export const PUBLISHER_TRUST = {
  depends:
    "While every snapshot comes from the team's publisher, the numbers depend on the team: the publisher decides which accounts are found and what each leaf says.",
  onChain:
    "On chain, only a \"no key seen\" leaf contradicted by a proof recorded at or before the snapshot block can be challenged. A wrong balance or a missed account can only be found by rebuilding the snapshot from the leaf file or an archive node.",
  join:
    "Anyone can run the open source publisher with their own key and a little ETH for gas and post a second stream to QsecIndex; this site lists it apart from the team's.",
} as const;

export const PUBLISHER_TRUST_TEXT = `${PUBLISHER_TRUST.depends} ${PUBLISHER_TRUST.onChain} ${PUBLISHER_TRUST.join}`;

/*
 * Status of each part of the product, from the deploy flags in contracts.ts and the snapshot counts read from QsecIndex (never
 * hard-coded). "runs today" only for what actually runs on Robinhood Chain now: the index and challenges need a snapshot, so
 * with none (or an unread count) they say what is live and what is still waiting.
 */
export type PartStatus = { live: boolean; label: string; note?: string };

export function partStatus(part: "index" | "proof" | "check" | "challenge" | "publisher", counts: SnapshotCounts = null): PartStatus {
  const index = indexLive();
  const proof = proofLive();
  const team = counts?.team ?? 0;
  const all = counts?.all ?? 0;
  switch (part) {
    case "check":
      return { live: true, label: "runs today" };
    case "proof":
      return proof
        ? { live: true, label: "runs today" }
        : { live: false, label: "built, not deployed yet", note: "The check already runs its compiled code on a Robinhood Chain node through eth_call with a state override; recording opens at deploy." };
    case "index":
      if (!index) return { live: false, label: "built, not deployed yet" };
      if (!TEAM_PUBLISHER) return { live: false, label: "publisher not configured yet", note: "QsecIndex is live; no team publisher address is set." };
      if (team > 0) return { live: true, label: "runs today" };
      return { live: false, label: counts === null ? "contract live" : "first snapshot pending", note: NO_SNAPSHOT_YET };
    case "challenge":
      if (!index) return { live: false, label: "built, not deployed yet" };
      if (all > 0) return { live: true, label: "runs today" };
      return { live: false, label: counts === null ? "contract live" : "live, nothing to challenge yet", note: counts === null ? "A challenge needs a published snapshot." : `${NO_SNAPSHOT_YET} Until then there is nothing to challenge.` };
    case "publisher":
      if (index && TEAM_PUBLISHER && team > 0) return { live: true, label: "runs today" };
      if (index && TEAM_PUBLISHER) return { live: false, label: "configured, first snapshot pending", note: "QsecIndex is live and the team publisher is set; its first snapshot is not on chain yet." };
      return {
        live: false,
        label: "dry run only",
        note: index
          ? "Built and run end to end against Robinhood Chain without sending. QsecIndex is live; it publishes once the team publisher is configured."
          : "Built and run end to end against Robinhood Chain without sending; it publishes once QsecIndex is deployed and the publisher is configured.",
      };
  }
}
