// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {LoopEscrow} from "../src/LoopEscrow.sol";

/// @notice Deploy LoopEscrow to qorechain-diana (EVM 9800).
/// Dry run (no broadcast):
///   forge script script/DeployLoopEscrow.s.sol:DeployLoopEscrow --rpc-url diana
/// Broadcast (only after the user confirms):
///   forge script script/DeployLoopEscrow.s.sol:DeployLoopEscrow \
///     --rpc-url https://evm-testnet.qore.host --broadcast --private-key $DEPLOYER_KEY
contract DeployLoopEscrow is Script {
    uint256 public constant DEFAULT_DELIVERY_TIMEOUT = 3600; // 1h: undelivered -> buyer refund
    uint256 public constant DEFAULT_REVIEW_WINDOW = 3600; // 1h: confirm / dispute, then auto-release
    /// Loop testnet deployer (qor1kmyzvwn6c97363gu4yt4j6yfkyc75jfs7hs9v3) acts as arbiter.
    address public constant DEFAULT_ARBITER = 0xB6c8263A7ac17D1d451CA917596889B131ea4930;

    function run() external {
        uint256 timeout = vm.envOr("DELIVERY_TIMEOUT", DEFAULT_DELIVERY_TIMEOUT);
        uint256 window = vm.envOr("REVIEW_WINDOW", DEFAULT_REVIEW_WINDOW);
        address arbiter = vm.envOr("LOOP_ARBITER", DEFAULT_ARBITER);
        vm.startBroadcast();
        LoopEscrow escrow = new LoopEscrow(timeout, window, arbiter);
        vm.stopBroadcast();
        console2.log("LoopEscrow deployed at", address(escrow));
        console2.log("deliveryTimeout", timeout);
        console2.log("reviewWindow", window);
        console2.log("arbiter", arbiter);
    }
}
