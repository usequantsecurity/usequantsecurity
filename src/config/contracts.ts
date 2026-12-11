import { isAddress } from "@/config/brand";

/*
 * Deployed addresses on Robinhood Chain 4663 (deployed by the owner on 11 Dec 2026). This is the one place the addresses
 * live; every page reads them from here.
 */
const DEPLOYED = {
  /** QsecExposureProof on Robinhood Chain 4663. */
  proof: "0xc0cab95842100b2459b3ab652b7572796403b149" as string,
  /** QsecIndex on Robinhood Chain 4663 (constructor argument: the QsecExposureProof address). */
  index: "0x28ec110298a3268709a4fca0b726c0084884ae06" as string,
  /** Block of the first of the two deployments: log scans start here. */
  deployBlock: 135623344,
  proofTx: "0xc12db8e6edb16a88983a30e1720fd504691a9546919fc513565fe3073bdbb6d8",
  indexTx: "0x690af833475e7f1875fe1fe71ee9c1e446f9772c75d2c0f0d8ee7aa57ca92600",
};

/*
 * Local test chain only (end-to-end runs): when the build's RPC is a 127.0.0.1 anvil node, addresses may come from
 * NEXT_PUBLIC_QSEC_LOCAL_* instead. Any other RPC ignores these variables, so a public build always uses DEPLOYED.
 */
const LOCAL_CHAIN = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL ?? "");
const LOCAL =
  LOCAL_CHAIN && process.env.NEXT_PUBLIC_QSEC_LOCAL_PROOF
    ? {
        proof: process.env.NEXT_PUBLIC_QSEC_LOCAL_PROOF,
        index: process.env.NEXT_PUBLIC_QSEC_LOCAL_INDEX ?? "",
        deployBlock: Number(process.env.NEXT_PUBLIC_QSEC_LOCAL_BLOCK ?? 0),
        proofTx: "",
        indexTx: "",
      }
    : null;

export const CONTRACTS = LOCAL ?? DEPLOYED;
export const isLocalChain = LOCAL !== null;

export const proofLive = () => isAddress(CONTRACTS.proof) && CONTRACTS.deployBlock > 0;
export const indexLive = () => isAddress(CONTRACTS.index) && CONTRACTS.deployBlock > 0;

/**
 * The team's publisher: the address whose snapshot stream the site shows by default. Anyone can publish their own stream
 * to QsecIndex; the site lists other publishers separately. Empty until the owner creates the publisher wallet.
 */
const TEAM_PUBLISHER_ADDRESS: string = "";
export const TEAM_PUBLISHER: string = (LOCAL_CHAIN && process.env.NEXT_PUBLIC_QSEC_LOCAL_PUBLISHER) || TEAM_PUBLISHER_ADDRESS;

/** A snapshot older than this is shown as late (the publisher runs once a day). */
export const LATE_AFTER_SEC = 26 * 3600;

/** Publisher gas balance below which /evidence shows a warning. */
export const LOW_BALANCE_WEI = 2_000_000_000_000_000n; // 0.002 ETH

/**
 * Team transactions shown on /evidence that are not discoverable from events (e.g. a deliberately invalid challenge sent to
 * prove refusal: a reverted transaction leaves no log). The page reads each hash's receipt from the chain and shows its real
 * status and gas. Empty until the team sends them.
 */
export const EVIDENCE_TXS: { hash: string; label: string; reason: string }[] = [];

/** Address that receives the code override in the one-click check while QsecExposureProof is not deployed yet. */
export const OVERRIDE_ADDRESS = "0x000000000000000000000000000000000000c0de";

/**
 * Address prefilled in "Check an address": an ordinary Robinhood Chain account read on 10 Dec 2026 at block 134852179
 * (no code, nonce 31, about 2.1 NVDA and 0.099 ETH). Chosen only because it is real and shows the typical "key visible"
 * case; it is not affiliated with the project.
 */
export const EXAMPLE_ADDRESS = "0xbb7797df392cced85a782528a43782d1f8d65b18";
