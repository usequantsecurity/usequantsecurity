// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {QsecExposureProof} from "../src/QsecExposureProof.sol";
import {QsecIndex} from "../src/QsecIndex.sol";
import {QsecTxSigner} from "../src/QsecTxSigner.sol";

/// @dev Exposes the library's decode for digest comparisons with viem.
contract SignerHarness {
    function decode(bytes calldata raw) external pure returns (QsecTxSigner.Signed memory) {
        return QsecTxSigner.decode(raw);
    }
}

/// @dev Stand-in for the ArbSys precompile: arbBlockNumber() returns a settable Robinhood Chain block number.
contract MockArbSys {
    uint256 public n;

    function set(uint256 v) external {
        n = v;
    }

    function arbBlockNumber() external view returns (uint256) {
        return n;
    }
}

abstract contract QsecBase is Test {
    struct Vec {
        string label;
        bytes raw;
        bytes32 hash;
        address signer;
        bytes pubKey;
        bytes32 digest;
        uint256 chainId;
        uint256 txType;
    }

    QsecExposureProof internal proof;
    QsecIndex internal index;
    SignerHarness internal harness;
    MockArbSys internal arb;
    Vec[] internal vecs;

    function setUp() public virtual {
        // Robinhood Chain block numbers come from ArbSys(0x64); install a controllable copy there.
        MockArbSys impl = new MockArbSys();
        vm.etch(address(0x64), address(impl).code);
        arb = MockArbSys(address(0x64));
        arb.set(134_000_000);
        proof = new QsecExposureProof();
        index = new QsecIndex(address(proof));
        harness = new SignerHarness();
        _loadVectors();
    }

    function _loadVectors() internal {
        string memory json = vm.readFile("test/fixtures/txs.json");
        for (uint256 i = 0; ; i++) {
            string memory p = string.concat(".vectors[", vm.toString(i), "]");
            if (!vm.keyExistsJson(json, p)) break;
            vecs.push(
                Vec({
                    label: vm.parseJsonString(json, string.concat(p, ".label")),
                    raw: vm.parseJsonBytes(json, string.concat(p, ".raw")),
                    hash: vm.parseJsonBytes32(json, string.concat(p, ".hash")),
                    signer: vm.parseJsonAddress(json, string.concat(p, ".signer")),
                    pubKey: vm.parseJsonBytes(json, string.concat(p, ".pubKey")),
                    digest: vm.parseJsonBytes32(json, string.concat(p, ".digest")),
                    chainId: vm.parseJsonUint(json, string.concat(p, ".chainId")),
                    txType: vm.parseJsonUint(json, string.concat(p, ".txType"))
                })
            );
        }
    }

    function _flip(bytes memory b, uint256 i) internal pure returns (bytes memory c) {
        c = bytes.concat(b);
        c[i] = bytes1(uint8(c[i]) ^ 0x01);
    }
}
