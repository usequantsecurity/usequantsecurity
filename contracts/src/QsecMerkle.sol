// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title QsecMerkle
/// @notice Leaf hashing and proof checking for QuantSecurity snapshots. Pairs are hashed in sorted order, so a proof is
///         just the list of sibling hashes. Leaves are hashed twice so no inner node can pass as a leaf.
library QsecMerkle {
    /// @notice Account kinds stored in a leaf.
    uint8 internal constant KIND_NO_KEY_SEEN = 0; // EOA, nonce 0 at the snapshot block and no proof recorded by then
    uint8 internal constant KIND_KEY_SEEN_NONCE = 1; // EOA with nonce > 0 at the snapshot block (it signed a transaction here)
    uint8 internal constant KIND_KEY_PROVEN = 2; // EOA with a QsecExposureProof record at or before the snapshot block
    uint8 internal constant KIND_CONTRACT = 3; // account with contract code (not an EIP-7702 delegation): no key of its own
    uint8 internal constant KIND_MAX = 3;

    function leaf(address account, uint8 kind, uint64 nonce, uint256[] memory balances) internal pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(account, kind, nonce, balances))));
    }

    function verify(bytes32[] calldata proof, bytes32 root, bytes32 leafHash) internal pure returns (bool) {
        bytes32 h = leafHash;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 p = proof[i];
            h = h < p ? keccak256(abi.encode(h, p)) : keccak256(abi.encode(p, h));
        }
        return h == root;
    }
}
