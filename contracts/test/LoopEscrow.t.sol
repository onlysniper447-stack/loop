// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {LoopEscrow} from "../src/LoopEscrow.sol";

contract LoopEscrowTest is Test {
    LoopEscrow internal escrow;

    address internal seller = makeAddr("seller");
    address internal buyer = makeAddr("buyer");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant PRICE = 1 ether;
    bytes32 internal constant HASH = keccak256("plaintext");
    string internal constant META = "ipfs://meta/1";
    uint256 internal constant TIMEOUT = 3600;

    function setUp() public {
        escrow = new LoopEscrow(TIMEOUT);
        vm.deal(seller, 100 ether);
        vm.deal(buyer, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    function _list() internal returns (uint256 listingId) {
        vm.prank(seller);
        listingId = escrow.createListing(PRICE, HASH, META);
    }

    function _buy(uint256 listingId) internal returns (uint256 orderId) {
        vm.prank(buyer);
        orderId = escrow.buy{value: PRICE}(listingId);
    }

    // ----------------------- happy path -----------------------

    function test_happyPath_listBuyDeliverConfirm() public {
        uint256 listingId = _list();
        assertEq(listingId, 1);

        LoopEscrow.Listing memory listing = escrow.getListing(listingId);
        assertEq(listing.seller, seller);
        assertEq(listing.price, PRICE);
        assertEq(listing.plaintextHash, HASH);
        assertTrue(listing.active);

        uint256 sellerBefore = seller.balance;
        uint256 orderId = _buy(listingId);
        assertEq(orderId, 1);
        assertEq(address(escrow).balance, PRICE);

        LoopEscrow.Order memory order = escrow.getOrder(orderId);
        assertEq(uint256(order.status), uint256(LoopEscrow.OrderStatus.Paid));
        assertEq(order.buyer, buyer);
        assertEq(order.seller, seller);

        vm.prank(seller);
        escrow.deliver(orderId, "blob://cid-abc", keccak256("envelope"));

        order = escrow.getOrder(orderId);
        assertEq(uint256(order.status), uint256(LoopEscrow.OrderStatus.Delivered));
        assertEq(order.ciphertextPointer, "blob://cid-abc");

        vm.prank(buyer);
        escrow.confirm(orderId);

        order = escrow.getOrder(orderId);
        assertEq(uint256(order.status), uint256(LoopEscrow.OrderStatus.Complete));
        assertEq(address(escrow).balance, 0);
        assertEq(seller.balance, sellerBefore + PRICE);
    }

    // ----------------------- createListing -----------------------

    function test_createListing_revertsZeroPrice() public {
        vm.prank(seller);
        vm.expectRevert(LoopEscrow.InvalidPrice.selector);
        escrow.createListing(0, HASH, META);
    }

    function test_createListing_revertsZeroHash() public {
        vm.prank(seller);
        vm.expectRevert(LoopEscrow.InvalidHash.selector);
        escrow.createListing(PRICE, bytes32(0), META);
    }

    function test_deactivateListing_onlySeller() public {
        uint256 listingId = _list();
        vm.prank(stranger);
        vm.expectRevert(LoopEscrow.NotSeller.selector);
        escrow.deactivateListing(listingId);

        vm.prank(seller);
        escrow.deactivateListing(listingId);
        assertFalse(escrow.getListing(listingId).active);
    }

    // ----------------------- buy -----------------------

    function test_buy_revertsWrongPayment() public {
        uint256 listingId = _list();
        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.IncorrectPayment.selector);
        escrow.buy{value: PRICE - 1}(listingId);
    }

    function test_buy_revertsInactive() public {
        uint256 listingId = _list();
        vm.prank(seller);
        escrow.deactivateListing(listingId);
        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.ListingInactive.selector);
        escrow.buy{value: PRICE}(listingId);
    }

    function test_buy_revertsMissingListing() public {
        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.ListingNotFound.selector);
        escrow.buy{value: PRICE}(999);
    }

    function test_buy_revertsSelfBuy() public {
        uint256 listingId = _list();
        vm.prank(seller);
        vm.expectRevert(LoopEscrow.BadStatus.selector);
        escrow.buy{value: PRICE}(listingId);
    }

    // ----------------------- deliver -----------------------

    function test_deliver_revertsNotSeller() public {
        uint256 orderId = _buy(_list());
        vm.prank(stranger);
        vm.expectRevert(LoopEscrow.NotSeller.selector);
        escrow.deliver(orderId, "ptr", keccak256("e"));
    }

    function test_deliver_revertsBadStatusAfterConfirm() public {
        uint256 orderId = _buy(_list());
        vm.prank(seller);
        escrow.deliver(orderId, "ptr", keccak256("e"));
        vm.prank(buyer);
        escrow.confirm(orderId);

        vm.prank(seller);
        vm.expectRevert(LoopEscrow.BadStatus.selector);
        escrow.deliver(orderId, "ptr2", keccak256("e2"));
    }

    function test_deliver_revertsEmptyPointer() public {
        uint256 orderId = _buy(_list());
        vm.prank(seller);
        vm.expectRevert(LoopEscrow.InvalidHash.selector);
        escrow.deliver(orderId, "", keccak256("e"));
    }

    // ----------------------- confirm -----------------------

    function test_confirm_revertsNotBuyer() public {
        uint256 orderId = _buy(_list());
        vm.prank(seller);
        escrow.deliver(orderId, "ptr", keccak256("e"));

        vm.prank(stranger);
        vm.expectRevert(LoopEscrow.NotBuyer.selector);
        escrow.confirm(orderId);
    }

    function test_confirm_revertsIfNotDelivered() public {
        uint256 orderId = _buy(_list());
        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.BadStatus.selector);
        escrow.confirm(orderId);
    }

    function test_confirm_revertsDoubleConfirm() public {
        uint256 orderId = _buy(_list());
        vm.prank(seller);
        escrow.deliver(orderId, "ptr", keccak256("e"));
        vm.prank(buyer);
        escrow.confirm(orderId);

        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.BadStatus.selector);
        escrow.confirm(orderId);
    }

    // ----------------------- refund -----------------------

    function test_refund_afterTimeout() public {
        uint256 orderId = _buy(_list());
        uint256 buyerBefore = buyer.balance;

        vm.warp(block.timestamp + TIMEOUT);
        vm.prank(buyer);
        escrow.refund(orderId);

        assertEq(uint256(escrow.getOrder(orderId).status), uint256(LoopEscrow.OrderStatus.Refunded));
        assertEq(address(escrow).balance, 0);
        assertEq(buyer.balance, buyerBefore + PRICE);
    }

    function test_refund_revertsBeforeTimeout() public {
        uint256 orderId = _buy(_list());
        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.TimeoutNotElapsed.selector);
        escrow.refund(orderId);
    }

    function test_refund_revertsNotBuyer() public {
        uint256 orderId = _buy(_list());
        vm.warp(block.timestamp + TIMEOUT);
        vm.prank(stranger);
        vm.expectRevert(LoopEscrow.NotBuyer.selector);
        escrow.refund(orderId);
    }

    function test_refund_revertsAfterDeliver() public {
        uint256 orderId = _buy(_list());
        vm.prank(seller);
        escrow.deliver(orderId, "ptr", keccak256("e"));
        vm.warp(block.timestamp + TIMEOUT);

        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.BadStatus.selector);
        escrow.refund(orderId);
    }

    function test_refund_revertsDoubleRefund() public {
        uint256 orderId = _buy(_list());
        vm.warp(block.timestamp + TIMEOUT);
        vm.prank(buyer);
        escrow.refund(orderId);

        vm.prank(buyer);
        vm.expectRevert(LoopEscrow.BadStatus.selector);
        escrow.refund(orderId);
    }

    // ----------------------- events -----------------------

    function test_events_emitted() public {
        vm.expectEmit(true, true, false, true);
        emit LoopEscrow.ListingCreated(1, seller, PRICE, HASH, META);
        uint256 listingId = _list();

        vm.expectEmit(true, true, true, true);
        emit LoopEscrow.OrderPaid(1, listingId, buyer, seller, PRICE);
        uint256 orderId = _buy(listingId);

        bytes32 envHash = keccak256("envelope");
        vm.expectEmit(true, true, false, true);
        emit LoopEscrow.OrderDelivered(orderId, seller, "ptr", envHash);
        vm.prank(seller);
        escrow.deliver(orderId, "ptr", envHash);

        vm.expectEmit(true, true, true, true);
        emit LoopEscrow.OrderConfirmed(orderId, buyer, seller, PRICE);
        vm.prank(buyer);
        escrow.confirm(orderId);
    }
}
