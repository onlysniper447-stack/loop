// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {LoopEscrow} from "../src/LoopEscrow.sol";

/// @notice Deploy LoopEscrow to qorechain-diana (EVM 9800).
/// Usage (after funding deployer — DO NOT run until user confirms):
///   forge script script/DeployLoopEscrow.s.sol:DeployLoopEscrow \
///     --rpc-url https://evm-testnet.qore.host \
///     --broadcast --private-key $DEPLOYER_KEY
contract DeployLoopEscrow is Script {
    uint256 public constant DEFAULT_TIMEOUT = 3600; // 1 hour demo window

    function run() external {
        uint256 timeout = vm.envOr("DELIVERY_TIMEOUT", DEFAULT_TIMEOUT);
        vm.startBroadcast();
        LoopEscrow escrow = new LoopEscrow(timeout);
        vm.stopBroadcast();
        console2.log("LoopEscrow deployed at", address(escrow));
        console2.log("deliveryTimeout", timeout);
    }
}
