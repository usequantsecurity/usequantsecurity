// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title QsecRlp
/// @notice A small, strict RLP reader over calldata. It only walks headers and returns byte ranges; it never copies
///         payloads. Every offset is checked against the end of the enclosing item, so truncated or overlong input
///         reverts with a named error instead of reading past the buffer.
library QsecRlp {
    error RlpEmpty();
    error RlpTruncated();
    error RlpNotList();
    error RlpNotString();
    error RlpNonCanonicalLength();
    error RlpTrailingBytes();
    error RlpTooManyItems();
    error RlpIntegerTooLong();

    /// @dev One decoded item: where its payload starts and how long it is, inside the original calldata buffer.
    struct Item {
        uint256 start; // offset of the first header byte
        uint256 payload; // offset of the first payload byte
        uint256 length; // payload length
        bool isList;
    }

    /// @notice Reads the header of the item at `offset` and checks it ends at or before `end`.
    function readItem(bytes calldata buf, uint256 offset, uint256 end) internal pure returns (Item memory it) {
        if (offset >= end) revert RlpEmpty();
        uint8 b0 = uint8(buf[offset]);
        it.start = offset;
        if (b0 < 0x80) {
            it.payload = offset;
            it.length = 1;
        } else if (b0 < 0xb8) {
            it.payload = offset + 1;
            it.length = b0 - 0x80;
            // A single byte below 0x80 must be encoded as itself.
            if (it.length == 1) {
                if (it.payload >= end) revert RlpTruncated();
                if (uint8(buf[it.payload]) < 0x80) revert RlpNonCanonicalLength();
            }
        } else if (b0 < 0xc0) {
            (it.payload, it.length) = _longLength(buf, offset, end, b0 - 0xb7);
        } else if (b0 < 0xf8) {
            it.isList = true;
            it.payload = offset + 1;
            it.length = b0 - 0xc0;
        } else {
            it.isList = true;
            (it.payload, it.length) = _longLength(buf, offset, end, b0 - 0xf7);
        }
        if (it.payload + it.length > end) revert RlpTruncated();
    }

    function _longLength(bytes calldata buf, uint256 offset, uint256 end, uint256 lenOfLen)
        private
        pure
        returns (uint256 payload, uint256 length)
    {
        // Lengths above 2^32 cannot occur in a transaction that fits in a block; refuse them early.
        if (lenOfLen > 4) revert RlpNonCanonicalLength();
        if (offset + 1 + lenOfLen > end) revert RlpTruncated();
        if (uint8(buf[offset + 1]) == 0) revert RlpNonCanonicalLength();
        for (uint256 i = 0; i < lenOfLen; i++) {
            length = (length << 8) | uint8(buf[offset + 1 + i]);
        }
        if (length < 56) revert RlpNonCanonicalLength();
        payload = offset + 1 + lenOfLen;
    }

    /// @notice Splits the list at `offset` into its direct children. The list must end exactly at `end`.
    /// @return items the children, in order (at most `maxItems`)
    function readList(bytes calldata buf, uint256 offset, uint256 end, uint256 maxItems)
        internal
        pure
        returns (Item[] memory items)
    {
        Item memory list = readItem(buf, offset, end);
        if (!list.isList) revert RlpNotList();
        if (list.payload + list.length != end) revert RlpTrailingBytes();
        Item[] memory tmp = new Item[](maxItems);
        uint256 n;
        uint256 cursor = list.payload;
        uint256 listEnd = list.payload + list.length;
        while (cursor < listEnd) {
            if (n == maxItems) revert RlpTooManyItems();
            Item memory child = readItem(buf, cursor, listEnd);
            tmp[n++] = child;
            cursor = child.payload + child.length;
        }
        items = new Item[](n);
        for (uint256 i = 0; i < n; i++) {
            items[i] = tmp[i];
        }
    }

    /// @notice Reads a string item as an unsigned integer of at most 32 bytes.
    function toUint(bytes calldata buf, Item memory it) internal pure returns (uint256 v) {
        if (it.isList) revert RlpNotString();
        if (it.length > 32) revert RlpIntegerTooLong();
        for (uint256 i = 0; i < it.length; i++) {
            v = (v << 8) | uint8(buf[it.payload + i]);
        }
    }

    /// @notice Header bytes for a list whose payload is `len` bytes long.
    function listHeader(uint256 len) internal pure returns (bytes memory) {
        if (len < 56) return abi.encodePacked(uint8(0xc0 + len));
        uint256 lenOfLen;
        for (uint256 x = len; x > 0; x >>= 8) lenOfLen++;
        bytes memory h = new bytes(1 + lenOfLen);
        h[0] = bytes1(uint8(0xf7 + lenOfLen));
        for (uint256 i = 0; i < lenOfLen; i++) {
            h[lenOfLen - i] = bytes1(uint8(len >> (8 * i)));
        }
        return h;
    }

    /// @notice RLP encoding of an unsigned integer (big-endian, no leading zeros).
    function encodeUint(uint256 v) internal pure returns (bytes memory) {
        if (v == 0) return hex"80";
        if (v < 0x80) return abi.encodePacked(uint8(v));
        uint256 n;
        for (uint256 x = v; x > 0; x >>= 8) n++;
        bytes memory out = new bytes(1 + n);
        out[0] = bytes1(uint8(0x80 + n));
        for (uint256 i = 0; i < n; i++) {
            out[n - i] = bytes1(uint8(v >> (8 * i)));
        }
        return out;
    }
}
