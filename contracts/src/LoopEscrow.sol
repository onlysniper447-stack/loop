// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title LoopEscrow
/// @notice Escrow for Loop, a post-quantum confidential data marketplace.
///
///  Trust model
///  - Commit at listing: the seller commits `plaintextHash` (SHA3-256 of the file).
///  - Commit at delivery: the seller posts a ciphertext pointer + `envelopeHash`.
///  - Buyer review window (`reviewWindow` after delivery): the buyer decrypts off-chain,
///    checks the file against `plaintextHash`, then either `confirm`s (pays seller) or
///    `dispute`s with the hash they computed (freezes the order).
///  - Silence is acceptance: after the window, anyone may `release` to the seller.
///  - Never delivered: the buyer may `refund` after `deliveryTimeout`.
///  - Disputes go to a trusted testnet `arbiter`, who `resolve`s to buyer or seller.
///    Decryption is off-chain, so the contract cannot prove a bad delivery by itself;
///    the committed hashes, the seller-signed envelope and the buyer's computed hash
///    are the evidence the arbiter weighs.
contract LoopEscrow {
    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    enum OrderStatus {
        None,
        Paid,
        Delivered,
        Complete, // paid out to seller (confirm, auto-release, or arbiter)
        Refunded, // paid back to buyer (delivery timeout, or arbiter)
        Disputed // buyer reported a hash mismatch inside the review window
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
        uint256 deliveredAt;
        bytes32 disputedHash; // SHA3-256 the buyer computed, when disputing
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    uint256 public nextListingId = 1;
    uint256 public nextOrderId = 1;

    /// @notice Seconds after payment before the buyer may refund if undelivered.
    uint256 public immutable deliveryTimeout;

    /// @notice Seconds after delivery during which the buyer may confirm or dispute.
    ///         After it, anyone may release the payment to the seller.
    uint256 public immutable reviewWindow;

    /// @notice Trusted testnet arbiter that resolves disputes.
    address public immutable arbiter;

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

    event OrderDisputed(
        uint256 indexed orderId,
        address indexed buyer,
        bytes32 committedHash,
        bytes32 computedHash
    );

    event OrderAutoReleased(
        uint256 indexed orderId,
        address indexed caller,
        address indexed seller,
        uint256 price
    );

    event DisputeResolved(
        uint256 indexed orderId,
        address indexed arbiter,
        bool refundedBuyer,
        address recipient,
        uint256 price
    );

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
    error ReviewWindowOpen();
    error ReviewWindowClosed();
    error HashMatchesCommitment();
    error NotArbiter();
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

    /// @param deliveryTimeout_ seconds after payment before an undelivered order can be refunded.
    /// @param reviewWindow_ seconds after delivery for the buyer to confirm or dispute.
    /// @param arbiter_ trusted dispute resolver (the deployer on testnet).
    constructor(uint256 deliveryTimeout_, uint256 reviewWindow_, address arbiter_) {
        require(deliveryTimeout_ > 0, "timeout");
        require(reviewWindow_ > 0, "window");
        if (arbiter_ == address(0)) revert ZeroAddress();
        deliveryTimeout = deliveryTimeout_;
        reviewWindow = reviewWindow_;
        arbiter = arbiter_;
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
            paidAt: block.timestamp,
            deliveredAt: 0,
            disputedHash: bytes32(0)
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
        order.deliveredAt = block.timestamp;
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
    // Buyer: dispute a delivery whose plaintext does not match the commitment
    // -------------------------------------------------------------------------

    /// @param computedHash SHA3-256 of the plaintext the buyer decrypted. Must differ
    ///        from the listing's committed `plaintextHash` (a match is not a dispute).
    function dispute(uint256 orderId, bytes32 computedHash) external {
        Order storage order = orders[orderId];
        if (order.status == OrderStatus.None) revert OrderNotFound();
        if (order.buyer != msg.sender) revert NotBuyer();
        if (order.status != OrderStatus.Delivered) revert BadStatus();
        if (block.timestamp >= order.deliveredAt + reviewWindow) revert ReviewWindowClosed();
        if (computedHash == bytes32(0)) revert InvalidHash();
        bytes32 committed = listings[order.listingId].plaintextHash;
        if (computedHash == committed) revert HashMatchesCommitment();

        order.disputedHash = computedHash;
        order.status = OrderStatus.Disputed;

        emit OrderDisputed(orderId, msg.sender, committed, computedHash);
    }

    // -------------------------------------------------------------------------
    // Anyone: auto-release to the seller after the review window
    // -------------------------------------------------------------------------

    function release(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        if (order.status == OrderStatus.None) revert OrderNotFound();
        if (order.status != OrderStatus.Delivered) revert BadStatus();
        if (block.timestamp < order.deliveredAt + reviewWindow) revert ReviewWindowOpen();

        uint256 price = order.price;
        address seller = order.seller;
        order.status = OrderStatus.Complete;

        _pay(seller, price);

        emit OrderAutoReleased(orderId, msg.sender, seller, price);
    }

    // -------------------------------------------------------------------------
    // Arbiter: resolve a dispute
    // -------------------------------------------------------------------------

    function resolve(uint256 orderId, bool refundBuyer) external nonReentrant {
        if (msg.sender != arbiter) revert NotArbiter();
        Order storage order = orders[orderId];
        if (order.status == OrderStatus.None) revert OrderNotFound();
        if (order.status != OrderStatus.Disputed) revert BadStatus();

        uint256 price = order.price;
        address recipient = refundBuyer ? order.buyer : order.seller;
        order.status = refundBuyer ? OrderStatus.Refunded : OrderStatus.Complete;

        _pay(recipient, price);

        emit DisputeResolved(orderId, msg.sender, refundBuyer, recipient, price);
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

    /// @notice When anyone may call `release` (0 unless the order is Delivered).
    function releaseAvailableAt(uint256 orderId) external view returns (uint256) {
        Order storage order = orders[orderId];
        if (order.status != OrderStatus.Delivered) return 0;
        return order.deliveredAt + reviewWindow;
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
