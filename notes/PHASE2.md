# Loop Phase 2

## forge test
20 passed (LoopEscrow.t.sol) — happy path, access control, refund timeout, double-confirm/refund, events.

## Deployer (fund this)
See `.loop-keys/deployer.address` (chmod 600). Private key in `.loop-keys/deployer.key` — never commit.

## UI
- Market, Create, Listing, Orders, Order (seal/deliver/decrypt/confirm/refund), Keys, Outsider demo
- Real ciphertext API under `data/ciphertext`
- `npm run build` passes

## Needs user
1. Fund deployer from faucet
2. Confirm deploy
3. Set NEXT_PUBLIC_LOOP_ESCROW_ADDRESS
4. Two funded demo accounts (local keys or QoreX on diana)
