// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title QsecBlock
/// @notice Robinhood Chain is an Arbitrum Nitro chain: inside the EVM, `block.number` is an Ethereum (L1) block number,
///         not the Robinhood Chain block number that receipts, logs and explorers show. Every block number this project
///         stores comes from ArbSys(0x64).arbBlockNumber(), so it can be compared with `log.blockNumber` directly.
///         On a chain without the ArbSys precompile (a plain local test node) the call fails and `block.number` is used.
library QsecBlock {
    address internal constant ARB_SYS = address(0x64);

    function current() internal view returns (uint64) {
        // A gas cap keeps a missing or placeholder precompile from eating the caller's gas.
        (bool ok, bytes memory ret) = ARB_SYS.staticcall{gas: 30_000}(abi.encodeWithSelector(0xa3b1b31d));
        if (ok && ret.length == 32) {
            uint256 n = abi.decode(ret, (uint256));
            if (n > 0 && n <= type(uint64).max) return uint64(n);
        }
        return uint64(block.number);
    }
}
