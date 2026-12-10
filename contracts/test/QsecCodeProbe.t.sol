// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {QsecCodeProbe} from "../src/QsecCodeProbe.sol";

contract QsecCodeProbeTest is Test {
    function test_sizesAndHeads() public {
        QsecCodeProbe p = new QsecCodeProbe();
        address eoa = address(0xBEEF);
        address delegated = address(0xD1);
        vm.etch(delegated, abi.encodePacked(hex"ef0100", address(0x1234)));
        address[] memory a = new address[](3);
        a[0] = eoa;
        a[1] = delegated;
        a[2] = address(p);
        (uint256[] memory sizes, bytes32[] memory heads) = p.probe(a);
        assertEq(sizes[0], 0);
        assertEq(heads[0], bytes32(0));
        assertEq(sizes[1], 23);
        assertEq(bytes3(heads[1]), bytes3(hex"ef0100"));
        assertGt(sizes[2], 23);
    }
}
