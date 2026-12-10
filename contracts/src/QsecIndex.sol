// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QsecMerkle} from "./QsecMerkle.sol";
import {QsecBlock} from "./QsecBlock.sol";

interface IQsecExposure {
    function provenAtBlock(address account) external view returns (uint64);
}

/// @title QsecIndex
/// @notice Daily public-key exposure snapshots. A publisher reads balances, nonces and code at one Robinhood Chain block,
///         classifies every covered account, builds a Merkle tree of (account, kind, nonce, balances) and publishes the
///         root here with the per-asset totals. Anyone may publish: each publisher has its own stream, and readers choose
///         whose stream they follow. Anyone may challenge a snapshot that lists an account as "no key seen" although
///         QsecExposureProof had already recorded a proof for it at or before the snapshot block; the challenge is
///         checked entirely on chain and marks the snapshot as challenged forever.
/// @dev No owner, no admin, no upgrade, no fees, holds no funds. A snapshot can never be edited or removed.
contract QsecIndex {
    struct Snapshot {
        address publisher;
        uint64 snapshotBlock; // Robinhood Chain block the data was read at
        uint64 publishedAtBlock; // Robinhood Chain block of the publish transaction (ArbSys)
        uint32 accounts; // number of leaves
        uint32 challenges; // number of successful challenges
        bytes32 root;
        bytes32 leavesHash; // keccak256 of the published leaf file
        bytes32 totalsHash; // keccak256(abi.encode(assets, totals, supplies))
    }

    uint256 public constant MAX_ASSETS = 32;
    uint256 public constant MAX_URI = 256;
    uint256 public constant KINDS = 4;

    /// @notice Challenge pre-check reason bits (0 = the challenge would succeed).
    uint8 public constant R_NO_SNAPSHOT = 1;
    uint8 public constant R_NOT_IN_SNAPSHOT = 2; // the leaf (with kind "no key seen") does not verify against the root
    uint8 public constant R_NO_PROOF_RECORDED = 4;
    uint8 public constant R_PROOF_AFTER_SNAPSHOT = 8;
    uint8 public constant R_ALREADY_CHALLENGED = 16;

    IQsecExposure public immutable EXPOSURE;

    mapping(uint256 => Snapshot) private _snapshots;
    mapping(uint256 => mapping(address => bool)) public challenged;
    /// @notice Latest snapshot id of each publisher (0 = none). Ids start at 1.
    mapping(address => uint256) public latestOf;
    uint256 public snapshotCount;

    event SnapshotPublished(
        uint256 indexed id,
        address indexed publisher,
        uint64 snapshotBlock,
        bytes32 root,
        bytes32 leavesHash,
        uint32 accounts,
        address[] assets,
        uint256[] totals,
        uint256[] supplies,
        string uri
    );
    event SnapshotChallenged(
        uint256 indexed id, address indexed account, address indexed challenger, uint64 provenAtBlock, uint64 snapshotBlock
    );

    error ZeroRoot();
    error ZeroLeavesHash();
    error NoAccounts();
    error BadAssets();
    error BadTotals();
    error BadSupplies();
    error UriTooLong();
    error SnapshotBlockNotPast(uint64 snapshotBlock, uint64 current);
    error SnapshotBlockNotAfterPrevious(uint64 snapshotBlock, uint64 previous);
    error ChallengeRejected(uint8 reasons);

    constructor(address exposure) {
        EXPOSURE = IQsecExposure(exposure);
    }

    /// @param assets asset addresses in leaf balance order; address(0) = ETH
    /// @param totals flattened per asset and kind: totals[i * 4 + kind] = sum of balances of `assets[i]` over leaves of `kind`
    /// @param supplies total supply of each asset at the snapshot block (0 where unknown, e.g. ETH)
    function publishSnapshot(
        uint64 snapshotBlock,
        bytes32 root,
        bytes32 leavesHash,
        uint32 accounts,
        address[] calldata assets,
        uint256[] calldata totals,
        uint256[] calldata supplies,
        string calldata uri
    ) external returns (uint256 id) {
        if (root == bytes32(0)) revert ZeroRoot();
        if (leavesHash == bytes32(0)) revert ZeroLeavesHash();
        if (accounts == 0) revert NoAccounts();
        if (assets.length == 0 || assets.length > MAX_ASSETS) revert BadAssets();
        for (uint256 i = 0; i < assets.length; i++) {
            for (uint256 j = i + 1; j < assets.length; j++) {
                if (assets[i] == assets[j]) revert BadAssets();
            }
        }
        if (totals.length != assets.length * KINDS) revert BadTotals();
        if (supplies.length != assets.length) revert BadSupplies();
        if (bytes(uri).length > MAX_URI) revert UriTooLong();
        uint64 nowBlock = QsecBlock.current();
        if (snapshotBlock >= nowBlock) revert SnapshotBlockNotPast(snapshotBlock, nowBlock);
        uint256 prevId = latestOf[msg.sender];
        if (prevId != 0) {
            uint64 prev = _snapshots[prevId].snapshotBlock;
            if (snapshotBlock <= prev) revert SnapshotBlockNotAfterPrevious(snapshotBlock, prev);
        }

        id = ++snapshotCount;
        _snapshots[id] = Snapshot({
            publisher: msg.sender,
            snapshotBlock: snapshotBlock,
            publishedAtBlock: nowBlock,
            accounts: accounts,
            challenges: 0,
            root: root,
            leavesHash: leavesHash,
            totalsHash: keccak256(abi.encode(assets, totals, supplies))
        });
        latestOf[msg.sender] = id;
        emit SnapshotPublished(id, msg.sender, snapshotBlock, root, leavesHash, accounts, assets, totals, supplies, uri);
    }

    function snapshot(uint256 id) external view returns (Snapshot memory) {
        return _snapshots[id];
    }

    /// @notice True when the leaf is part of snapshot `id`.
    function verifyLeaf(
        uint256 id,
        address account,
        uint8 kind,
        uint64 nonce,
        uint256[] calldata balances,
        bytes32[] calldata proof
    ) public view returns (bool) {
        Snapshot storage s = _snapshots[id];
        if (s.root == bytes32(0) || kind > QsecMerkle.KIND_MAX) return false;
        return QsecMerkle.verify(proof, s.root, QsecMerkle.leaf(account, kind, nonce, balances));
    }

    /// @notice Pre-check for challenge(): returns 0 when the challenge would succeed, otherwise the R_* reason bits.
    function checkChallenge(
        uint256 id,
        address account,
        uint64 nonce,
        uint256[] calldata balances,
        bytes32[] calldata proof
    ) public view returns (uint8 reasons, uint64 provenAt) {
        Snapshot storage s = _snapshots[id];
        if (s.root == bytes32(0)) return (R_NO_SNAPSHOT, 0);
        if (!QsecMerkle.verify(proof, s.root, QsecMerkle.leaf(account, QsecMerkle.KIND_NO_KEY_SEEN, nonce, balances))) {
            reasons |= R_NOT_IN_SNAPSHOT;
        }
        provenAt = EXPOSURE.provenAtBlock(account);
        if (provenAt == 0) reasons |= R_NO_PROOF_RECORDED;
        else if (provenAt > s.snapshotBlock) reasons |= R_PROOF_AFTER_SNAPSHOT;
        if (challenged[id][account]) reasons |= R_ALREADY_CHALLENGED;
    }

    /// @notice Shows on chain that snapshot `id` listed `account` as "no key seen" although a QsecExposureProof record
    ///         for it existed at or before the snapshot block. No bond: an invalid challenge simply reverts.
    function challenge(
        uint256 id,
        address account,
        uint64 nonce,
        uint256[] calldata balances,
        bytes32[] calldata proof
    ) external {
        (uint8 reasons, uint64 provenAt) = checkChallenge(id, account, nonce, balances, proof);
        if (reasons != 0) revert ChallengeRejected(reasons);
        challenged[id][account] = true;
        Snapshot storage s = _snapshots[id];
        s.challenges += 1;
        emit SnapshotChallenged(id, account, msg.sender, provenAt, s.snapshotBlock);
    }
}
