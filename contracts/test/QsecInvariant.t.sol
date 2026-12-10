// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QsecBase} from "./QsecBase.sol";
import {QsecExposureProof} from "../src/QsecExposureProof.sol";
import {QsecIndex} from "../src/QsecIndex.sol";
import {MockArbSys} from "./QsecBase.sol";
import {CommonBase} from "forge-std/Base.sol";
import {StdUtils} from "forge-std/StdUtils.sol";

/// Random sequences of proofs, snapshots and challenges, with a ghost model the contracts must agree with.
contract QsecHandler is CommonBase, StdUtils {
    QsecExposureProof public proof;
    QsecIndex public index;
    MockArbSys public arb;
    bytes[] internal raws;
    bytes[] internal keys;
    address[] internal signers;

    mapping(address => bool) public ghostRecorded;
    mapping(bytes32 => bool) public ghostTx;
    uint256 public ghostExposed;
    uint256 public ghostProofs;
    uint256 public ghostChallenges;
    uint256 public ghostSnapshots;

    constructor(QsecExposureProof p, QsecIndex i, MockArbSys a, bytes[] memory r, bytes[] memory k, address[] memory s) {
        proof = p;
        index = i;
        arb = a;
        raws = r;
        keys = k;
        signers = s;
    }

    function submit(uint256 which) external {
        uint256 i = which % raws.length;
        bytes32 h = keccak256(raws[i]);
        try proof.submitProof(raws[i], keys[i]) returns (address s) {
            require(!ghostTx[h], "reused tx accepted");
            ghostTx[h] = true;
            ghostProofs++;
            if (!ghostRecorded[s]) {
                ghostRecorded[s] = true;
                ghostExposed++;
            }
        } catch {
            require(ghostTx[h], "valid proof refused");
        }
    }

    function advance(uint256 by) external {
        arb.set(arb.n() + bound(by, 1, 1000));
    }

    /// Publishes a one-leaf snapshot listing a signer as "no key seen", then tries to challenge it.
    function publishAndChallenge(uint256 which, uint256 back) external {
        address s = signers[which % signers.length];
        uint256[] memory bal = new uint256[](1);
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(s, uint8(0), uint64(0), bal))));
        address[] memory assets = new address[](1);
        uint64 snapBlock = uint64(arb.n() - bound(back, 1, 50));
        address publisher = address(uint160(0x1000 + ghostSnapshots));
        vm.prank(publisher);
        uint256 id = index.publishSnapshot(snapBlock, leaf, leaf, 1, assets, new uint256[](4), new uint256[](1), "");
        ghostSnapshots++;
        uint64 at = proof.provenAtBlock(s);
        bool shouldWork = at != 0 && at <= snapBlock;
        try index.challenge(id, s, 0, bal, new bytes32[](0)) {
            require(shouldWork, "invalid challenge accepted");
            ghostChallenges++;
        } catch {
            require(!shouldWork, "valid challenge refused");
        }
    }
}

contract QsecInvariantTest is QsecBase {
    QsecHandler internal handler;

    function setUp() public override {
        super.setUp();
        bytes[] memory r = new bytes[](vecs.length);
        bytes[] memory k = new bytes[](vecs.length);
        address[] memory s = new address[](vecs.length);
        for (uint256 i = 0; i < vecs.length; i++) {
            r[i] = vecs[i].raw;
            k[i] = vecs[i].pubKey;
            s[i] = vecs[i].signer;
        }
        handler = new QsecHandler(proof, index, arb, r, k, s);
        targetContract(address(handler));
    }

    function invariant_countsMatchModel() public view {
        assertEq(proof.exposedCount(), handler.ghostExposed());
        assertEq(proof.proofCount(), handler.ghostProofs());
        assertGe(proof.proofCount(), proof.exposedCount());
        assertEq(index.snapshotCount(), handler.ghostSnapshots());
    }

    function invariant_challengesMatchModel() public view {
        uint256 sum;
        for (uint256 id = 1; id <= index.snapshotCount(); id++) sum += index.snapshot(id).challenges;
        assertEq(sum, handler.ghostChallenges());
    }

    function invariant_holdsNoFunds() public view {
        assertEq(address(proof).balance, 0);
        assertEq(address(index).balance, 0);
    }
}
