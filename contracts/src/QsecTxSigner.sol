// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QsecRlp} from "./QsecRlp.sol";

/// @title QsecTxSigner
/// @notice Rebuilds the exact digest an Ethereum-style transaction signer signed, from the raw signed transaction bytes,
///         and returns the signature next to it. Supported: legacy (EIP-155 and pre-EIP-155 v = 27/28), EIP-2930 (0x01),
///         EIP-1559 (0x02) and EIP-7702 (0x04). Arbitrum system types (0x64 and up) carry no signature and are refused.
library QsecTxSigner {
    using QsecRlp for bytes;

    error UnsupportedTxType(uint8 txType);
    error BadFieldCount(uint256 got);
    error BadV();
    error BadYParity();
    error BadSignatureValues();
    error HighS();
    error TxTooLarge();

    /// @dev secp256k1 group order n and n/2 (EIP-2: s above n/2 is refused, as every client has done since Homestead).
    uint256 internal constant N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
    uint256 internal constant HALF_N = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    /// @dev Raw transactions above this size are refused; a block cannot carry anything near it on Robinhood Chain.
    uint256 internal constant MAX_RAW = 131072;

    struct Signed {
        bytes32 digest; // keccak256 of the signed payload
        uint8 v; // 27 or 28, as ecrecover expects
        bytes32 r;
        bytes32 s;
        uint256 chainId; // 0 for a pre-EIP-155 legacy transaction (no chain id was signed)
        uint8 txType; // 0 legacy, 1, 2, 4
    }

    /// @notice Decodes `raw` and rebuilds the signed digest. Reverts on anything malformed.
    function decode(bytes calldata raw) internal pure returns (Signed memory out) {
        if (raw.length == 0) revert QsecRlp.RlpEmpty();
        if (raw.length > MAX_RAW) revert TxTooLarge();
        uint8 first = uint8(raw[0]);
        if (first >= 0xc0) {
            _legacy(raw, out);
        } else if (first == 0x01 || first == 0x02 || first == 0x04) {
            _typed(raw, first, out);
        } else {
            revert UnsupportedTxType(first);
        }
        if (out.r == bytes32(0) || uint256(out.r) >= N || out.s == bytes32(0)) revert BadSignatureValues();
        if (uint256(out.s) > HALF_N) revert HighS();
    }

    function _legacy(bytes calldata raw, Signed memory out) private pure {
        QsecRlp.Item[] memory it = QsecRlp.readList(raw, 0, raw.length, 9);
        if (it.length != 9) revert BadFieldCount(it.length);
        uint256 v = QsecRlp.toUint(raw, it[6]);
        out.r = bytes32(QsecRlp.toUint(raw, it[7]));
        out.s = bytes32(QsecRlp.toUint(raw, it[8]));
        // The first six fields (nonce, gasPrice, gas, to, value, data) are signed byte for byte as they appear.
        uint256 sixStart = it[0].start;
        uint256 sixEnd = it[5].payload + it[5].length;
        bytes calldata six = raw[sixStart:sixEnd];
        bytes memory content;
        if (v == 27 || v == 28) {
            out.v = uint8(v);
            content = six;
        } else if (v >= 35) {
            uint256 chainId = (v - 35) / 2;
            out.chainId = chainId;
            out.v = uint8(27 + ((v - 35) % 2));
            content = bytes.concat(six, QsecRlp.encodeUint(chainId), hex"8080");
        } else {
            revert BadV();
        }
        out.digest = keccak256(bytes.concat(QsecRlp.listHeader(content.length), content));
    }

    function _typed(bytes calldata raw, uint8 txType, Signed memory out) private pure {
        uint256 expected = txType == 0x01 ? 11 : txType == 0x02 ? 12 : 13;
        QsecRlp.Item[] memory it = QsecRlp.readList(raw, 1, raw.length, 13);
        if (it.length != expected) revert BadFieldCount(it.length);
        uint256 yParity = QsecRlp.toUint(raw, it[expected - 3]);
        if (yParity > 1) revert BadYParity();
        out.v = uint8(27 + yParity);
        out.r = bytes32(QsecRlp.toUint(raw, it[expected - 2]));
        out.s = bytes32(QsecRlp.toUint(raw, it[expected - 1]));
        out.chainId = QsecRlp.toUint(raw, it[0]);
        out.txType = txType;
        // Signed payload: type byte || rlp(all fields except yParity, r, s), the fields copied exactly as they appear.
        uint256 bodyStart = it[0].start;
        uint256 bodyEnd = it[expected - 4].payload + it[expected - 4].length;
        bytes calldata body = raw[bodyStart:bodyEnd];
        out.digest = keccak256(bytes.concat(bytes1(txType), QsecRlp.listHeader(body.length), body));
    }
}
