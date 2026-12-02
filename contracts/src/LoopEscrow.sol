// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title LoopEscrow
/// @notice Escrow for Loop, a post-quantum confidential data marketplace.
///         Buyer funds lock in escrow; seller delivers a ciphertext pointer;
///         buyer confirms and the seller is paid. Funds are never stuck:
///         undelivered orders can be refunded after `deliveryTimeout`.
contract LoopEscrow {
    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    enum OrderStatus {
        None,
        Paid,
        Delivered,
        Complete,
        Refunded
    }

    struct Listing {
        address seller;
        uint256 price; // native QOR (wei)
        bytes32 plaintextHash;
        string metadataURI;
        bool active;
    }

    struct Order {
        uint256 listingId;
        address buyer;
        address seller;
        uint256 price;
        OrderStatus status;
        string ciphertextPointer;
        bytes32 envelopeHash;
        uint256 paidAt;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    uint256 public nextListingId = 1;
    uint256 public nextOrderId = 1;

    /// @notice Seconds after payment before the buyer may refund if undelivered.
    uint256 public deliveryTimeout;

    mapping(uint256 => Listing) public listings;
    mapping(uint256 => Order) public orders;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event ListingCreated(
        uint256 indexed listingId,
        address indexed seller,
        uint256 price,
        bytes32 plaintextHash,
        string metadataURI
    );

    event OrderPaid(
        uint256 indexed orderId,
        uint256 indexed listingId,
        address indexed buyer,
        address seller,
        uint256 price
    );

    event OrderDelivered(
        uint256 indexed orderId,
        address indexed seller,
        string ciphertextPointer,
        bytes32 envelopeHash
    );

    event OrderConfirmed(
        uint256 indexed orderId,
        address indexed buyer,
        address indexed seller,
        uint256 price
    );

    event OrderRefunded(
        uint256 indexed orderId,
        address indexed buyer,
        uint256 price
    );

    event DeliveryTimeoutUpdated(uint256 oldTimeout, uint256 newTimeout);

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error InvalidPrice();
    error InvalidHash();
    error ListingNotFound();
    error ListingInactive();
    error IncorrectPayment();
    error OrderNotFound();
    error NotSeller();
    error NotBuyer();
    error BadStatus();
    error TimeoutNotElapsed();
    error ZeroAddress();
    error TransferFailed();
    error Reentrancy();

    // -------------------------------------------------------------------------
    // Reentrancy
    // -------------------------------------------------------------------------

    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;
    uint256 private _status;

    modifier nonReentrant() {
        if (_status == _ENTERED) revert Reentrancy();
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /// @param deliveryTimeout_ default delivery window (e.g. 3600 for a 1h demo).
    constructor(uint256 deliveryTimeout_) {
        require(deliveryTimeout_ > 0, "timeout");
        deliveryTimeout = deliveryTimeout_;
        _status = _NOT_ENTERED;
    }

    // -------------------------------------------------------------------------
    // Seller: create listing
    // -------------------------------------------------------------------------

    function createListing(
        uint256 price,
        bytes32 plaintextHash,
        string calldata metadataURI
    ) external returns (uint256 listingId) {
        if (price == 0) revert InvalidPrice();
        if (plaintextHash == bytes32(0)) revert InvalidHash();

        listingId = nextListingId++;
        listings[listingId] = Listing({
            seller: msg.sender,
            price: price,
            plaintextHash: plaintextHash,
            metadataURI: metadataURI,
            active: true
        });

        emit ListingCreated(listingId, msg.sender, price, plaintextHash, metadataURI);
    }

    /// @notice Seller may deactivate a listing (no effect on existing orders).
    function deactivateListing(uint256 listingId) external {
        Listing storage listing = listings[listingId];
        if (listing.seller == address(0)) revert ListingNotFound();
        if (listing.seller != msg.sender) revert NotSeller();
        listing.active = false;
    }

    // -------------------------------------------------------------------------
    // Buyer: fund escrow
    // -------------------------------------------------------------------------

    function buy(uint256 listingId) external payable nonReentrant returns (uint256 orderId) {
        Listing storage listing = listings[listingId];
        if (listing.seller == address(0)) revert ListingNotFound();
        if (!listing.active) revert ListingInactive();
        if (msg.value != listing.price) revert IncorrectPayment();
        if (listing.seller == msg.sender) revert BadStatus(); // cannot buy own listing

        orderId = nextOrderId++;
        orders[orderId] = Order({
            listingId: listingId,
            buyer: msg.sender,
            seller: listing.seller,
            price: listing.price,
            status: OrderStatus.Paid,
            ciphertextPointer: "",
            envelopeHash: bytes32(0),
            paidAt: block.timestamp
        });

        emit OrderPaid(orderId, listingId, msg.sender, listing.seller, listing.price);
    }

    // -------------------------------------------------------------------------
    // Seller: deliver sealed pointer
    // -------------------------------------------------------------------------

    function deliver(
        uint256 orderId,
        string calldata ciphertextPointer,
        bytes32 envelopeHash
    ) external {
        Order storage order = orders[orderId];
        if (order.status == OrderStatus.None) revert OrderNotFound();
        if (order.seller != msg.sender) revert NotSeller();
        if (order.status != OrderStatus.Paid) revert BadStatus();
        if (envelopeHash == bytes32(0)) revert InvalidHash();
        if (bytes(ciphertextPointer).length == 0) revert InvalidHash();

        order.ciphertextPointer = ciphertextPointer;
        order.envelopeHash = envelopeHash;
        order.status = OrderStatus.Delivered;

        emit OrderDelivered(orderId, msg.sender, ciphertextPointer, envelopeHash);
    }

    // -------------------------------------------------------------------------
    // Buyer: confirm and release funds
    // -------------------------------------------------------------------------

    function confirm(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        if (order.status == OrderStatus.None) revert OrderNotFound();
        if (order.buyer != msg.sender) revert NotBuyer();
        if (order.status != OrderStatus.Delivered) revert BadStatus();

        uint256 price = order.price;
        address seller = order.seller;
        order.status = OrderStatus.Complete;

        _pay(seller, price);

        emit OrderConfirmed(orderId, msg.sender, seller, price);
    }

    // -------------------------------------------------------------------------
    // Buyer: refund after timeout if never delivered
    // -------------------------------------------------------------------------

    function refund(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        if (order.status == OrderStatus.None) revert OrderNotFound();
        if (order.buyer != msg.sender) revert NotBuyer();
        if (order.status != OrderStatus.Paid) revert BadStatus();
        if (block.timestamp < order.paidAt + deliveryTimeout) revert TimeoutNotElapsed();

        uint256 price = order.price;
        order.status = OrderStatus.Refunded;

        _pay(msg.sender, price);

        emit OrderRefunded(orderId, msg.sender, price);
    }

    // -------------------------------------------------------------------------
    // Views
    // -------------------------------------------------------------------------

    function getListing(uint256 listingId) external view returns (Listing memory) {
        return listings[listingId];
    }

    function getOrder(uint256 orderId) external view returns (Order memory) {
        return orders[orderId];
    }

    function refundAvailableAt(uint256 orderId) external view returns (uint256) {
        Order storage order = orders[orderId];
        if (order.status != OrderStatus.Paid) return 0;
        return order.paidAt + deliveryTimeout;
    }

    // -------------------------------------------------------------------------
    // Internal
    // -------------------------------------------------------------------------

    function _pay(address to, uint256 amount) internal {
        if (to == address(0)) revert ZeroAddress();
        (bool ok, ) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
