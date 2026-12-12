/*
 * Copy that depends on whether QsecIndex holds a snapshot yet. The counts come from the chain (src/lib/server/snapcount.ts);
 * `null` means the chain could not be read, and then the wording is the one that is true in both states. Nothing here says a
 * snapshot feature runs before a snapshot exists.
 */

/** Snapshot events read from QsecIndex: from the team publisher, and from any publisher. */
export type SnapshotCounts = { team: number; all: number } | null;

export const NO_SNAPSHOT_YET = "QsecIndex is live; daily snapshots start once the team publisher runs.";

const hasTeam = (c: SnapshotCounts) => c !== null && c.team > 0;
const hasAny = (c: SnapshotCounts) => c !== null && c.all > 0;

export function snapshotCopy(c: SnapshotCounts) {
  const team = hasTeam(c);
  const known = c !== null;
  return {
    /** Home card "Any address, checked live". */
    homeCheckCard: team
      ? "Paste an address: its nonce, code and covered balances are read from Robinhood Chain now, and its leaf in the latest snapshot is recomputed in your browser against the root on chain."
      : known
        ? `Paste an address: its nonce, code and covered balances are read from Robinhood Chain now. ${NO_SNAPSHOT_YET} From the first one on, its leaf is recomputed in your browser against the root on chain.`
        : "Paste an address: its nonce, code and covered balances are read from Robinhood Chain now, and once a snapshot exists its leaf is recomputed in your browser against the root on chain.",
    /** Home section "Check an address". */
    homeCheckSection: team
      ? "Nonce, contract code or EIP-7702 delegation, ETH and stock token balances, the proof record and the account's leaf in the latest snapshot, with the Merkle path recomputed in your browser."
      : known
        ? `Nonce, contract code or EIP-7702 delegation, ETH and stock token balances and the proof record. ${NO_SNAPSHOT_YET} From the first one on, the account's leaf and its Merkle path are recomputed in your browser.`
        : "Nonce, contract code or EIP-7702 delegation, ETH and stock token balances and the proof record; once a snapshot exists, also the account's leaf with the Merkle path recomputed in your browser.",
    /** Home card "Snapshots anyone can challenge". */
    homeChallengeCard: hasAny(c)
      ? "If a snapshot says \"no key seen\" for an address that had a proof recorded at or before the snapshot block, anyone can send that leaf and its Merkle proof to QsecIndex. The contract decides; no bond, no admin."
      : `If a snapshot says "no key seen" for an address that had a proof recorded at or before the snapshot block, anyone can send that leaf and its Merkle proof to QsecIndex. The contract decides; no bond, no admin. ${known ? `${NO_SNAPSHOT_YET} Until then there is nothing to challenge.` : "There is something to challenge only once a snapshot exists."}`,
    /** /address subtitle (after "Live reads from <chain>: "). */
    addressLead: team
      ? "nonce, code, covered balances and the proof record, plus the address's leaf in the latest snapshot, recomputed in your browser."
      : known
        ? `nonce, code, covered balances and the proof record. ${NO_SNAPSHOT_YET} From the first one on, the address's leaf is recomputed in your browser.`
        : "nonce, code, covered balances and the proof record, plus, once a snapshot exists, the address's leaf recomputed in your browser.",
    /** llms.txt status line. */
    llmsStatus: !known
      ? "Snapshot count could not be read just now; /api/health has the live state."
      : c.all === 0
        ? `${NO_SNAPSHOT_YET} No snapshot has been published yet.`
        : `QsecIndex holds ${c.all} snapshot${c.all === 1 ? "" : "s"}, ${c.team} from the team publisher.`,
  };
}
