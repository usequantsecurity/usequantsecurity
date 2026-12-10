// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {QsecExposureProof} from "../src/QsecExposureProof.sol";
import {QsecIndex} from "../src/QsecIndex.sol";

interface IERC20Meta {
    function totalSupply() external view returns (uint256);
    function symbol() external view returns (string memory);
    function balanceOf(address) external view returns (uint256);
}

interface IFeed {
    function description() external view returns (string memory);
    function decimals() external view returns (uint8);
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

/// Runs against a fork of Robinhood Chain mainnet (chain 4663). Skipped unless QSEC_FORK_URL is set, e.g. the local
/// DNS-over-HTTPS relay: node scripts/rpc-relay.mjs 49801, then
///   QSEC_FORK_URL=http://127.0.0.1:49801 forge test --match-contract QsecForkTest --evm-version cancun -vv
contract QsecForkTest is Test {
    QsecExposureProof internal proof;
    QsecIndex internal index;

    address internal constant ETH_USD = 0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9;
    address internal constant NVDA = 0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC;
    address internal constant BEACON = 0xe10b6f6B275de231345c20D14Ab812db62151b00;
    bytes32 internal constant BEACON_SLOT = 0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50;

    bool internal forked;

    function setUp() public {
        string memory url = vm.envOr("QSEC_FORK_URL", string(""));
        if (bytes(url).length == 0) return;
        vm.createSelectFork(url);
        forked = true;
        proof = new QsecExposureProof();
        index = new QsecIndex(address(proof));
    }

    function test_fork_chainIs4663() public view {
        if (!forked) return;
        assertEq(block.chainid, 4663);
    }

    /// Real Robinhood Chain transactions from the fixture file: recorded on the fork for the sender the chain reports.
    function test_fork_realTransactionsProve() public {
        if (!forked) return;
        string memory json = vm.readFile("test/fixtures/txs.json");
        uint256 real;
        for (uint256 i = 0; ; i++) {
            string memory p = string.concat(".vectors[", vm.toString(i), "]");
            if (!vm.keyExistsJson(json, p)) break;
            if (keccak256(bytes(vm.parseJsonString(json, string.concat(p, ".source")))) != keccak256("robinhood-chain")) continue;
            bytes memory raw = vm.parseJsonBytes(json, string.concat(p, ".raw"));
            bytes memory key = vm.parseJsonBytes(json, string.concat(p, ".pubKey"));
            address from = vm.parseJsonAddress(json, string.concat(p, ".signer"));
            uint256 g = gasleft();
            address got = proof.submitProof(raw, key);
            uint256 used = g - gasleft();
            emit log_named_uint(string.concat("submitProof gas, ", vm.parseJsonString(json, string.concat(p, ".label"))), used);
            assertEq(got, from);
            real++;
        }
        assertGe(real, 3);
    }

    /// The ETH/USD feed and an official stock token the publisher reads are what the site says they are.
    function test_fork_feedAndStockToken() public view {
        if (!forked) return;
        assertEq(IFeed(ETH_USD).description(), "ETH / USD");
        assertEq(IFeed(ETH_USD).decimals(), 8);
        (, int256 answer,, uint256 updatedAt,) = IFeed(ETH_USD).latestRoundData();
        assertGt(answer, 0);
        assertGt(updatedAt, 0);
        assertEq(IERC20Meta(NVDA).symbol(), "NVDA");
        assertGt(IERC20Meta(NVDA).totalSupply(), 0);
        assertEq(address(uint160(uint256(vm.load(NVDA, BEACON_SLOT)))), BEACON);
    }

    /// On a fork the ArbSys precompile is not executable; the contracts fall back to block.number without reverting.
    function test_fork_publishWorksOnFork() public {
        if (!forked) return;
        address[] memory assets = new address[](2);
        assets[1] = NVDA;
        uint256 g = gasleft();
        index.publishSnapshot(uint64(block.number - 10), keccak256("r"), keccak256("f"), 100, assets, new uint256[](8), new uint256[](2), "");
        emit log_named_uint("publishSnapshot gas (2 assets)", g - gasleft());
    }
}
