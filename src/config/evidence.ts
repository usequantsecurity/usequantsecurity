/*
 * Facts shown on /evidence and /api/proof. Test counts are from the runs listed (10 Dec 2026; npm test re-run 12 Dec 2026); re-run and update when tests
 * change. Gas numbers are NOT kept here: /evidence measures them from real transaction receipts once the contracts are live.
 */
export const TESTS = {
  date: "2026-12-10",
  forge: { total: 35, fork: 4, suites: ["QsecExposureProof (19)", "QsecIndex (8)", "QsecInvariant (3 invariants)", "QsecFork (4, Robinhood Chain fork)", "QsecCodeProbe (1)"] },
  npm: { total: 51, files: ["txcodec", "merkle", "publisher snapshot", "relay", "relay limits", "snapshot wording", "USD values"] as string[] },
  e2e: {
    total: 8,
    note: "Contracts deployed on a local fork of Robinhood Chain, the open publisher posted a real snapshot, the site read it, a proof was recorded from the wallet dialog, and a team test snapshot was challenged and counted. verify-deployment passed on that deployment and failed with the addresses swapped.",
  },
};

/** Covered contracts read from Robinhood Chain on 10 Dec 2026 by scripts/check-onchain.mjs (output kept in the repository). */
export const CHAIN_CHECK = {
  date: "2026-12-10",
  head: 134834938,
  items: [
    "10 stock tokens: proxy code hash 0x6c1fdd40…d65630, beacon 0xe10b6f6b…151b00 in the EIP-1967 beacon slot, name ending in \"• Robinhood Token\", supply above zero",
    "10 Chainlink stock feeds and the ETH / USD feed: description matches the ticker, 8 decimals",
    "Multicall3 at 0xcA11bde0…CA11 and ArbSys at 0x…64 answer",
  ],
};
