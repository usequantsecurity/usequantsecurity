// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QsecBase} from "./QsecBase.sol";
import {QsecExposureProof} from "../src/QsecExposureProof.sol";
import {QsecTxSigner} from "../src/QsecTxSigner.sol";
import {QsecRlp} from "../src/QsecRlp.sol";

contract QsecExposureProofTest is QsecBase {
    event Exposed(
        address indexed account,
        bytes32 pubKeyX,
        bytes32 pubKeyY,
        bytes32 indexed txHash,
        uint256 chainIdTx,
        uint8 txType,
        uint64 provenAtBlock,
        address indexed submitter
    );

    function test_vectorsLoaded() public view {
        assertGe(vecs.length, 10, "fixture vectors");
    }

    /// Every viem-signed and real Robinhood Chain transaction: same digest as viem, same signer as the chain/viem.
    function test_digestAndSignerMatchViem() public view {
        for (uint256 i = 0; i < vecs.length; i++) {
            Vec memory v = vecs[i];
            QsecTxSigner.Signed memory s = harness.decode(v.raw);
            assertEq(s.digest, v.digest, string.concat("digest ", v.label));
            assertEq(s.chainId, v.chainId, string.concat("chainId ", v.label));
            assertEq(uint256(s.txType), v.txType, string.concat("type ", v.label));
            (address signer,,) = proof.recoverSigner(v.raw);
            assertEq(signer, v.signer, string.concat("signer ", v.label));
            assertEq(keccak256(v.raw), v.hash, string.concat("hash ", v.label));
        }
    }

    function test_submitRecordsOncePerAddress() public {
        // The real Robinhood Chain vectors come from distinct senders; record each.
        uint256 firsts;
        for (uint256 i = 0; i < vecs.length; i++) {
            Vec memory v = vecs[i];
            bool isNew = proof.provenAtBlock(v.signer) == 0;
            (,,,, uint8 status) = proof.checkProof(v.raw, v.pubKey);
            assertEq(status, isNew ? 0 : 1, v.label);
            if (isNew) {
                vm.expectEmit(true, true, true, true);
                emit Exposed(
                    v.signer, _x(v.pubKey), _y(v.pubKey), v.hash, v.chainId, uint8(v.txType), 134_000_000, address(this)
                );
                firsts++;
            }
            assertEq(proof.submitProof(v.raw, v.pubKey), v.signer);
            QsecExposureProof.Exposure memory e = proof.exposureOf(v.signer);
            assertEq(e.provenAtBlock, 134_000_000);
        }
        assertEq(proof.exposedCount(), firsts);
        assertEq(proof.proofCount(), vecs.length);
        // The first viem vector's record keeps the first transaction.
        assertEq(proof.exposureOf(vecs[0].signer).txHash, vecs[0].hash);
    }

    function test_sameTxTwiceRefused_checkProofReportsIt() public {
        Vec memory v = vecs[0];
        proof.submitProof(v.raw, v.pubKey);
        (,,,, uint8 status) = proof.checkProof(v.raw, v.pubKey);
        assertEq(status, 2);
        vm.expectRevert(abi.encodeWithSelector(QsecExposureProof.TxAlreadyUsed.selector, v.hash));
        proof.submitProof(v.raw, v.pubKey);
    }

    function test_keyOfAnotherAddressRefused() public {
        Vec memory v = vecs[0];
        Vec memory other = vecs[vecs.length - 1];
        vm.expectRevert(
            abi.encodeWithSelector(
                QsecExposureProof.KeyDoesNotMatchSigner.selector, v.signer, other.signer
            )
        );
        proof.submitProof(v.raw, other.pubKey);
        (,,,, uint8 status) = proof.checkProof(v.raw, other.pubKey);
        assertEq(status, 3);
    }

    function test_badKeyLength() public {
        Vec memory v = vecs[0];
        vm.expectRevert(QsecExposureProof.BadPublicKeyLength.selector);
        proof.submitProof(v.raw, bytes.concat(hex"04", v.pubKey));
        (,,,, uint8 status) = proof.checkProof(v.raw, hex"00");
        assertEq(status, 3);
    }

    /// One flipped byte in the signed fields (here the last calldata byte, 0xef -> 0xee) changes the recovered signer.
    function test_tamperedCalldataByteChangesSigner() public {
        Vec memory v = vecs[0]; // legacy EIP-155: ... data 0xdeadbeef, v, r, s
        bytes memory bad = bytes.concat(v.raw);
        bool done;
        for (uint256 i = 0; i + 3 < bad.length; i++) {
            if (bad[i] == 0xde && bad[i + 1] == 0xad && bad[i + 2] == 0xbe && bad[i + 3] == 0xef) {
                bad[i + 3] = 0xee;
                done = true;
                break;
            }
        }
        assertTrue(done);
        (address s,,) = proof.recoverSigner(bad);
        assertTrue(s != v.signer);
        vm.expectRevert();
        proof.submitProof(bad, v.pubKey);
    }

    /// Changing the chain id field of a typed transaction changes the digest: the key no longer matches.
    function test_wrongChainIdRefused() public {
        Vec memory v = _first(2, 4663);
        // type byte, list header (1 byte for < 56, else 2), then chainId 4663 = 0x82 0x12 0x37.
        bytes memory bad = bytes.concat(v.raw);
        uint256 at = _find(bad, hex"821237");
        bad[at + 2] = 0x38; // 4664
        QsecTxSigner.Signed memory s = harness.decode(bad);
        assertEq(s.chainId, 4664);
        (address signer,,) = proof.recoverSigner(bad);
        assertTrue(signer != v.signer);
        vm.expectRevert();
        proof.submitProof(bad, v.pubKey);
    }

    /// EIP-155 legacy: the chain id lives in v; a v for another chain recovers someone else.
    function test_legacyWrongVRefused() public view {
        Vec memory v = _first(0, 4663);
        bytes memory bad = bytes.concat(v.raw);
        // v = 4663*2+35 = 9361 = 0x2491 or 0x2492, encoded 0x82 0x24 0x91/0x92
        uint256 at = _find(bad, hex"8224");
        bad[at + 2] = bytes1(uint8(bad[at + 2]) + 2); // chain id 4664, same parity
        (address signer, uint256 chainId,) = proof.recoverSigner(bad);
        assertEq(chainId, 4664);
        assertTrue(signer != v.signer);
    }

    function test_highSRefused() public {
        Vec memory v = _first(2, 4663);
        QsecTxSigner.Signed memory s = harness.decode(v.raw);
        uint256 highS = QsecTxSigner.N - uint256(s.s);
        // Re-encode the tail: replace s (33 bytes: 0xa0 + 32) at the end of the raw tx with n - s.
        bytes memory bad = bytes.concat(v.raw);
        uint256 L = bad.length;
        require(bad[L - 33] == 0xa0, "s not 32 bytes in this vector");
        for (uint256 i = 0; i < 32; i++) {
            bad[L - 32 + i] = bytes1(uint8(highS >> (8 * (31 - i))));
        }
        vm.expectRevert(QsecTxSigner.HighS.selector);
        proof.submitProof(bad, v.pubKey);
    }

    function test_unsupportedTypesRefused() public {
        vm.expectRevert(abi.encodeWithSelector(QsecTxSigner.UnsupportedTxType.selector, uint8(0x03)));
        proof.recoverSigner(hex"03c0");
        vm.expectRevert(abi.encodeWithSelector(QsecTxSigner.UnsupportedTxType.selector, uint8(0x6a)));
        proof.recoverSigner(hex"6ac0");
        vm.expectRevert(abi.encodeWithSelector(QsecTxSigner.UnsupportedTxType.selector, uint8(0x64)));
        proof.recoverSigner(hex"64c0");
    }

    function test_malformedRlp() public {
        Vec memory v = vecs[0];
        // truncated
        bytes memory t = new bytes(v.raw.length - 1);
        for (uint256 i = 0; i < t.length; i++) t[i] = v.raw[i];
        vm.expectRevert();
        proof.recoverSigner(t);
        // trailing byte
        vm.expectRevert(QsecRlp.RlpTrailingBytes.selector);
        proof.recoverSigner(bytes.concat(v.raw, hex"00"));
        // wrong field count: an empty list
        vm.expectRevert(abi.encodeWithSelector(QsecTxSigner.BadFieldCount.selector, 0));
        proof.recoverSigner(hex"c0");
        vm.expectRevert(abi.encodeWithSelector(QsecTxSigner.BadFieldCount.selector, 0));
        proof.recoverSigner(hex"02c0");
        vm.expectRevert(QsecRlp.RlpEmpty.selector);
        proof.recoverSigner(hex"");
        // non-canonical single byte
        vm.expectRevert(QsecRlp.RlpNonCanonicalLength.selector);
        proof.recoverSigner(hex"c28101");
        // too many items in a typed list
        bytes memory many = new bytes(16);
        many[0] = 0x02;
        many[1] = bytes1(uint8(0xc0 + 14));
        for (uint256 i = 2; i < 16; i++) many[i] = 0x01;
        vm.expectRevert(QsecRlp.RlpTooManyItems.selector);
        proof.recoverSigner(many);
    }

    function test_tooLarge() public {
        bytes memory big = new bytes(131073);
        big[0] = 0xc0;
        vm.expectRevert(QsecTxSigner.TxTooLarge.selector);
        proof.recoverSigner(big);
    }

    /// Without ArbSys code (plain local node) the record falls back to block.number.
    function test_blockFallbackWithoutArbSys() public {
        vm.etch(address(0x64), hex"");
        vm.roll(777);
        proof.submitProof(vecs[0].raw, vecs[0].pubKey);
        assertEq(proof.provenAtBlock(vecs[0].signer), 777);
    }

    /// A placeholder precompile (0xfe, as forks show) must not eat the caller's gas.
    function test_blockFallbackWithInvalidPrecompile() public {
        vm.etch(address(0x64), hex"fe");
        vm.roll(888);
        proof.submitProof{gas: 400_000}(vecs[0].raw, vecs[0].pubKey);
        assertEq(proof.provenAtBlock(vecs[0].signer), 888);
    }

    function test_noFundsAccepted() public {
        (bool ok,) = address(proof).call{value: 1}("");
        assertFalse(ok);
    }

    // ---- fuzz ----

    /// Random bytes never panic: they either decode or revert with a named error (selector, never Panic or empty data).
    function testFuzz_decoderNeverPanics(bytes calldata junk) public view {
        try proof.recoverSigner(junk) returns (address, uint256, uint8) {}
        catch (bytes memory err) {
            assertGe(err.length, 4, "named error expected");
            assertTrue(bytes4(err) != bytes4(0x4e487b71), "panic");
        }
    }

    /// Typed-transaction prefixes with random bodies: same property.
    function testFuzz_typedBodiesNeverPanic(uint8 t, bytes calldata body) public view {
        uint8 ty = [uint8(0x01), 0x02, 0x04][t % 3];
        bytes memory raw = bytes.concat(bytes1(ty), body);
        try this.decodeExt(raw) {}
        catch (bytes memory err) {
            assertGe(err.length, 4, "named error expected");
            assertTrue(bytes4(err) != bytes4(0x4e487b71), "panic");
        }
    }

    function decodeExt(bytes calldata raw) external view returns (address, uint256, uint8) {
        return proof.recoverSigner(raw);
    }

    /// Flipping any single bit of a valid transaction never yields a record for the original signer.
    function testFuzz_singleBitFlipNeverRecordsOriginal(uint256 which, uint256 pos, uint8 bit) public {
        Vec memory v = vecs[which % vecs.length];
        bytes memory bad = bytes.concat(v.raw);
        uint256 i = pos % bad.length;
        bad[i] = bytes1(uint8(bad[i]) ^ uint8(1 << (bit % 8)));
        try proof.submitProof(bad, v.pubKey) returns (address) {
            // Only possible when the flip hit a part the signature does not cover; that never happens in these
            // encodings, so any success is a failure of the test.
            revert("flipped transaction accepted");
        } catch {}
        assertEq(proof.provenAtBlock(v.signer), 0);
    }

    // ---- helpers ----

    function _x(bytes memory k) internal pure returns (bytes32 r) {
        assembly {
            r := mload(add(k, 32))
        }
    }

    function _y(bytes memory k) internal pure returns (bytes32 r) {
        assembly {
            r := mload(add(k, 64))
        }
    }

    function _first(uint256 txType, uint256 chainId) internal view returns (Vec memory) {
        for (uint256 i = 0; i < vecs.length; i++) {
            if (vecs[i].txType == txType && vecs[i].chainId == chainId) return vecs[i];
        }
        revert("no vector");
    }

    function _find(bytes memory hay, bytes memory needle) internal pure returns (uint256) {
        for (uint256 i = 0; i + needle.length <= hay.length; i++) {
            bool ok = true;
            for (uint256 j = 0; j < needle.length; j++) {
                if (hay[i + j] != needle[j]) {
                    ok = false;
                    break;
                }
            }
            if (ok) return i;
        }
        revert("needle not found");
    }
}
