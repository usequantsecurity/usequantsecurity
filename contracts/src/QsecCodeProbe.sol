// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title QsecCodeProbe
/// @notice Read-only helper for the off-chain publisher. It is never deployed: the publisher places its runtime at an unused
///         address with an eth_call state override and asks for the code size and the first 32 code bytes of many
///         accounts in one call. An EIP-7702 delegated account shows the 23-byte designator 0xef0100 || address.
contract QsecCodeProbe {
    function probe(address[] calldata accounts) external view returns (uint256[] memory sizes, bytes32[] memory heads) {
        uint256 n = accounts.length;
        sizes = new uint256[](n);
        heads = new bytes32[](n);
        for (uint256 i; i < n; ++i) {
            address a = accounts[i];
            uint256 size = a.code.length;
            sizes[i] = size;
            if (size != 0) {
                bytes32 h;
                assembly {
                    let p := mload(0x40)
                    mstore(p, 0)
                    extcodecopy(a, p, 0, 32)
                    h := mload(p)
                }
                heads[i] = h;
            }
        }
    }
}
