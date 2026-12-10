// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QsecBase} from "./QsecBase.sol";
import {QsecIndex} from "../src/QsecIndex.sol";

contract QsecIndexTest is QsecBase {
    struct L {
        address account;
        uint8 kind;
        uint64 nonce;
        uint256[] balances;
        bytes32[] proof;
    }

    bytes32 internal root;
    L[] internal leaves;
    address[] internal assets;

    event SnapshotChallenged(
        uint256 indexed id, address indexed account, address indexed challenger, uint64 provenAtBlock, uint64 snapshotBlock
    );

    function setUp() public override {
        super.setUp();
        string memory json = vm.readFile("test/fixtures/merkle.json");
        root = vm.parseJsonBytes32(json, ".root");
        for (uint256 i = 0; ; i++) {
            string memory p = string.concat(".leaves[", vm.toString(i), "]");
            if (!vm.keyExistsJson(json, p)) break;
            L storage l = leaves.push();
            l.account = vm.parseJsonAddress(json, string.concat(p, ".account"));
            l.kind = uint8(vm.parseJsonUint(json, string.concat(p, ".kind")));
            l.nonce = uint64(vm.parseJsonUint(json, string.concat(p, ".nonce")));
            l.balances = vm.parseJsonUintArray(json, string.concat(p, ".balances"));
            l.proof = vm.parseJsonBytes32Array(json, string.concat(p, ".proof"));
        }
        assets.push(address(0));
        assets.push(address(0xA11CE));
        assets.push(address(0xB0B));
    }

    function _publish(address who, uint64 atBlock) internal returns (uint256 id) {
        uint256[] memory totals = new uint256[](12);
        uint256[] memory supplies = new uint256[](3);
        vm.prank(who);
        id = index.publishSnapshot(atBlock, root, keccak256("leaves file"), uint32(leaves.length), assets, totals, supplies, "");
    }

    function test_fixtureLoaded() public view {
        assertEq(leaves.length, 7);
    }

    /// Roots and proofs built by the TypeScript publisher verify in the contract.
    function test_typescriptProofsVerify() public {
        uint256 id = _publish(address(this), 133_999_000);
        for (uint256 i = 0; i < leaves.length; i++) {
            L storage l = leaves[i];
            assertTrue(index.verifyLeaf(id, l.account, l.kind, l.nonce, l.balances, l.proof));
            // Any other kind fails.
            assertFalse(index.verifyLeaf(id, l.account, (l.kind + 1) % 4, l.nonce, l.balances, l.proof));
            // A changed balance fails.
            uint256[] memory b = new uint256[](l.balances.length);
            for (uint256 j = 0; j < b.length; j++) b[j] = l.balances[j];
            b[0] += 1;
            assertFalse(index.verifyLeaf(id, l.account, l.kind, l.nonce, b, l.proof));
        }
        assertFalse(index.verifyLeaf(id, leaves[0].account, 9, 0, leaves[0].balances, leaves[0].proof));
        assertFalse(index.verifyLeaf(99, leaves[0].account, 0, 0, leaves[0].balances, leaves[0].proof));
    }

    function test_publishStoresEverything() public {
        uint256 id = _publish(address(0xCAFE), 133_999_000);
        QsecIndex.Snapshot memory s = index.snapshot(id);
        assertEq(s.publisher, address(0xCAFE));
        assertEq(s.snapshotBlock, 133_999_000);
        assertEq(s.publishedAtBlock, 134_000_000);
        assertEq(s.root, root);
        assertEq(s.accounts, 7);
        assertEq(index.latestOf(address(0xCAFE)), id);
        assertEq(index.snapshotCount(), 1);
    }

    function test_publishRules() public {
        uint256[] memory totals = new uint256[](12);
        uint256[] memory supplies = new uint256[](3);
        vm.expectRevert(QsecIndex.ZeroRoot.selector);
        index.publishSnapshot(1, bytes32(0), bytes32(uint256(1)), 1, assets, totals, supplies, "");
        vm.expectRevert(QsecIndex.ZeroLeavesHash.selector);
        index.publishSnapshot(1, root, bytes32(0), 1, assets, totals, supplies, "");
        vm.expectRevert(QsecIndex.NoAccounts.selector);
        index.publishSnapshot(1, root, root, 0, assets, totals, supplies, "");
        vm.expectRevert(QsecIndex.BadTotals.selector);
        index.publishSnapshot(1, root, root, 1, assets, new uint256[](11), supplies, "");
        vm.expectRevert(QsecIndex.BadSupplies.selector);
        index.publishSnapshot(1, root, root, 1, assets, totals, new uint256[](2), "");
        address[] memory dup = new address[](2);
        vm.expectRevert(QsecIndex.BadAssets.selector);
        index.publishSnapshot(1, root, root, 1, dup, new uint256[](8), new uint256[](2), "");
        vm.expectRevert(QsecIndex.BadAssets.selector);
        index.publishSnapshot(1, root, root, 1, new address[](0), new uint256[](0), new uint256[](0), "");
        vm.expectRevert(QsecIndex.UriTooLong.selector);
        index.publishSnapshot(1, root, root, 1, assets, totals, supplies, string(new bytes(257)));
        // The snapshot block must be in the past (Robinhood Chain numbering, from ArbSys).
        vm.expectRevert(abi.encodeWithSelector(QsecIndex.SnapshotBlockNotPast.selector, uint64(134_000_000), uint64(134_000_000)));
        index.publishSnapshot(134_000_000, root, root, 1, assets, totals, supplies, "");
        // Monotonic per publisher, independent across publishers.
        _publish(address(this), 100);
        vm.expectRevert(abi.encodeWithSelector(QsecIndex.SnapshotBlockNotAfterPrevious.selector, uint64(100), uint64(100)));
        index.publishSnapshot(100, root, root, 1, assets, totals, supplies, "");
        _publish(address(0xBEEF), 50);
        _publish(address(this), 101);
        assertEq(index.snapshotCount(), 3);
    }

    /// A leaf listed as "no key seen" although a proof was recorded at or before the snapshot block.
    function test_validChallenge() public {
        // Make the fixture's first "no key seen" account the signer of a recorded proof: use a real vector's signer.
        // The fixture accounts are synthetic, so record a proof for a vector and build a one-leaf tree for that signer.
        Vec memory v = vecs[0];
        proof.submitProof(v.raw, v.pubKey); // proven at 134_000_000
        uint256[] memory bal = new uint256[](3);
        bal[0] = 5 ether;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(v.signer, uint8(0), uint64(0), bal))));
        uint256[] memory totals = new uint256[](12);
        arb.set(134_000_100);
        uint256 id = index.publishSnapshot(134_000_050, leaf, leaf, 1, assets, totals, new uint256[](3), "");
        bytes32[] memory empty = new bytes32[](0);
        (uint8 reasons, uint64 at) = index.checkChallenge(id, v.signer, 0, bal, empty);
        assertEq(reasons, 0);
        assertEq(at, 134_000_000);
        vm.expectEmit(true, true, true, true);
        emit SnapshotChallenged(id, v.signer, address(0xD00D), 134_000_000, 134_000_050);
        vm.prank(address(0xD00D));
        index.challenge(id, v.signer, 0, bal, empty);
        assertEq(index.snapshot(id).challenges, 1);
        assertTrue(index.challenged(id, v.signer));
        (reasons,) = index.checkChallenge(id, v.signer, 0, bal, empty);
        assertEq(reasons, index.R_ALREADY_CHALLENGED());
        vm.expectRevert(abi.encodeWithSelector(QsecIndex.ChallengeRejected.selector, index.R_ALREADY_CHALLENGED()));
        index.challenge(id, v.signer, 0, bal, empty);
    }

    function test_challengeRejections() public {
        Vec memory v = vecs[0];
        uint256[] memory bal = new uint256[](3);
        bytes32[] memory empty = new bytes32[](0);
        bytes32 leaf0 = keccak256(bytes.concat(keccak256(abi.encode(v.signer, uint8(0), uint64(0), bal))));
        bytes32 leaf1 = keccak256(bytes.concat(keccak256(abi.encode(v.signer, uint8(1), uint64(4), bal))));
        uint256[] memory totals = new uint256[](12);

        // No snapshot.
        (uint8 r,) = index.checkChallenge(5, v.signer, 0, bal, empty);
        assertEq(r, index.R_NO_SNAPSHOT());

        // No proof recorded.
        uint256 id = index.publishSnapshot(133_000_000, leaf0, leaf0, 1, assets, totals, new uint256[](3), "");
        (r,) = index.checkChallenge(id, v.signer, 0, bal, empty);
        assertEq(r, index.R_NO_PROOF_RECORDED());
        vm.expectRevert(abi.encodeWithSelector(QsecIndex.ChallengeRejected.selector, index.R_NO_PROOF_RECORDED()));
        index.challenge(id, v.signer, 0, bal, empty);

        // Proof recorded AFTER the snapshot block: the publisher could not have known.
        proof.submitProof(v.raw, v.pubKey); // at 134_000_000 > 133_000_000
        (r,) = index.checkChallenge(id, v.signer, 0, bal, empty);
        assertEq(r, index.R_PROOF_AFTER_SNAPSHOT());

        // Leaf with kind "key seen": a challenge only targets "no key seen" leaves.
        arb.set(134_000_200);
        vm.prank(address(0x99));
        uint256 id2 = index.publishSnapshot(134_000_100, leaf1, leaf1, 1, assets, totals, new uint256[](3), "");
        (r,) = index.checkChallenge(id2, v.signer, 4, bal, empty);
        assertEq(r, index.R_NOT_IN_SNAPSHOT());
        // Wrong balances: not in snapshot.
        vm.prank(address(0x98));
        uint256 id3 = index.publishSnapshot(134_000_100, leaf0, leaf0, 1, assets, totals, new uint256[](3), "");
        bal[1] = 1;
        (r,) = index.checkChallenge(id3, v.signer, 0, bal, empty);
        assertEq(r, index.R_NOT_IN_SNAPSHOT());
    }

    function test_noAdminSurface() public view {
        // The only state-changing entry points are publishSnapshot and challenge; there is no owner.
        (bool ok,) = address(index).staticcall(abi.encodeWithSignature("owner()"));
        assertFalse(ok);
        (ok,) = address(proof).staticcall(abi.encodeWithSignature("owner()"));
        assertFalse(ok);
    }

    function testFuzz_randomProofNeverVerifies(bytes32[] calldata junk, uint8 kind, uint64 nonce) public {
        uint256 id = _publish(address(this), 1);
        vm.assume(junk.length < 12);
        L storage l = leaves[0];
        bool same = junk.length == l.proof.length;
        if (same) {
            for (uint256 i = 0; i < junk.length; i++) {
                if (junk[i] != l.proof[i]) same = false;
            }
        }
        vm.assume(!same || kind != l.kind || nonce != l.nonce);
        assertFalse(index.verifyLeaf(id, l.account, kind, nonce, l.balances, junk));
    }
}
