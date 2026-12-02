# Loop

Post-quantum confidential data marketplace on QoreChain testnet `qorechain-diana`.

**One-liner:** Sell data, not your secrets. Loop seals every file to its buyer with ML-KEM-1024.

## Stack

- Next.js 15 (App Router) + Tailwind
- `@qorechain/qoreseal` 0.1.0 — hybrid ML-KEM-1024 + X25519 seal/open
- `@qorechain/qoresign` 0.2.0 — recipient cards + `signMessage` / `verifyMessage`
- `LoopEscrow.sol` — EVM escrow on chain id **9800**
- Ciphertext stored via Next.js API (`/api/ciphertext`) — ciphertext only

## Quick start

```bash
npm install
npm run prove          # offline seal→open proof
npm run dev            # http://localhost:3000

# contracts
cd contracts && forge test
```

## Configure escrow

1. Fund the deployer address (see notes / team) from https://dashboard.qorechain.io/faucet
2. Deploy (when confirmed):

```bash
cd contracts
export DEPLOYER_KEY=$(cat ../.loop-keys/deployer.key)
forge script script/DeployLoopEscrow.s.sol:DeployLoopEscrow \
  --rpc-url https://evm-testnet.qore.host --broadcast --private-key $DEPLOYER_KEY
# optional overrides: DELIVERY_TIMEOUT, REVIEW_WINDOW (seconds), LOOP_ARBITER (address)
```

3. Set `NEXT_PUBLIC_LOOP_ESCROW_ADDRESS` in `.env.local`.

## Trust model

> **Commit → verify in the browser → confirm, dispute, or auto-release.**

At listing, the seller commits the file's SHA3-256 hash on chain; at delivery, the buyer's browser decrypts the sealed file and checks it against that commitment before payment can be released. If the hash doesn't match, the buyer disputes within the 1-hour review window; if the buyer stays silent, the escrow auto-releases to the seller, and an order that's never delivered refunds to the buyer after the delivery timeout.

| Step | On chain | Who |
|------|----------|-----|
| List | `plaintextHash` (SHA3-256 of the file) + public metadata | seller |
| Buy | price locked in `LoopEscrow`, `paidAt` | buyer |
| Deliver | ciphertext pointer + `envelopeHash`, `deliveredAt`; envelope signed with QoreSign | seller |
| Review (`reviewWindow`, 1 h) | `confirm` → seller paid · `dispute(computedHash)` → frozen | buyer |
| Silence | after `deliveredAt + reviewWindow`, `release` → seller paid | anyone |
| Never delivered | after `paidAt + deliveryTimeout` (1 h), `refund` → buyer paid | buyer |
| Dispute | `resolve(orderId, refundBuyer)` → buyer or seller paid | arbiter |

```mermaid
stateDiagram-v2
    [*] --> Paid: buy (price locked)
    Paid --> Delivered: deliver (pointer + envelopeHash)
    Paid --> Refunded: refund (after deliveryTimeout, buyer)
    Delivered --> Complete: confirm (buyer, hash matches)
    Delivered --> Complete: release (anyone, after reviewWindow)
    Delivered --> Disputed: dispute(computedHash) (buyer, inside reviewWindow)
    Disputed --> Refunded: resolve(refundBuyer = true) (arbiter)
    Disputed --> Complete: resolve(refundBuyer = false) (arbiter)
    Complete --> [*]: seller paid
    Refunded --> [*]: buyer paid
```

Views: `refundAvailableAt(orderId)`, `releaseAvailableAt(orderId)`, `deliveryTimeout()`, `reviewWindow()`, `arbiter()`.
Events: `OrderPaid`, `OrderDelivered`, `OrderConfirmed`, `OrderDisputed`, `OrderAutoReleased`, `DisputeResolved`, `OrderRefunded`.

## Limits (honest)

- QoreSeal protects **content** only — addresses, amounts, timing, envelope size are public.
- No ZK quality proofs; preview + plaintext hash are the trust signal.
- **The arbiter is trusted.** On testnet it is the deployer (`0xB6c8…4930`). Decryption happens off-chain, so the contract cannot prove a delivery was garbage by itself; the seller's committed `plaintextHash`, the seller-signed envelope (`envelopeHash`) and the buyer's `computedHash` recorded with the dispute are the evidence the arbiter weighs. A buyer could also dispute dishonestly; the arbiter can ask the buyer to reveal the decrypted file and check its hash. Future upgrade: a ZK proof of correct decryption (buyer proves "this envelope opens to a plaintext whose hash ≠ commitment" without revealing it) or an arbiter committee / optimistic challenge game instead of one key.
- Silence counts as acceptance: a buyer who doesn't review within the window loses the right to dispute.
- Local demo keys hold seal material in the browser; use throwaway testnet mnemonics only.
- On-chain `MsgRegisterKEMKey` via QoreX native is supported in the product path; the Loop card directory unblocks sealing before that registration lands.

## License

MIT

## Testnet deployment (qorechain-diana)

| Item | Value |
|------|-------|
| Chain ID | `9800` (`0x2648`) |
| EVM RPC | `https://evm-testnet.qore.host` |
| LoopEscrow (v2: review window, dispute, auto-release) | `0xcDbdaaD6E81425F3e45b47377052Af10Ec9548C8` |
| v2 deploy tx | `0x0a07f0c10e39c1549d2c91816001ce55f180ed4ec3230c23f5c59f16bf925c1d` (block 11165673) |
| LoopEscrow (v1, superseded) | `0xA3B5129F46B347a37Fb105f6A1F83a81838a57F4` |
| Delivery timeout | 3600 seconds |
| Review window | 3600 seconds |
| Arbiter | deployer `0xB6c8263A7ac17D1d451CA917596889B131ea4930` |
| Deployer | `0xB6c8263A7ac17D1d451CA917596889B131ea4930` / `qor1kmyzvwn6c97363gu4yt4j6yfkyc75jfs7hs9v3` |
| Explorer | https://explore.qore.network |

