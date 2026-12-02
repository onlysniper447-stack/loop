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
```

3. Set `NEXT_PUBLIC_LOOP_ESCROW_ADDRESS` in `.env.local`.

## Limits (honest)

- QoreSeal protects **content** only — addresses, amounts, timing, envelope size are public.
- No ZK quality proofs; preview + plaintext hash are the trust signal.
- Local demo keys hold seal material in the browser; use throwaway testnet mnemonics only.
- On-chain `MsgRegisterKEMKey` via QoreX native is supported in the product path; the Loop card directory unblocks sealing before that registration lands.

## License

MIT

## Testnet deployment (qorechain-diana)

| Item | Value |
|------|-------|
| Chain ID | `9800` (`0x2648`) |
| EVM RPC | `https://evm-testnet.qore.host` |
| LoopEscrow | `0xA3B5129F46B347a37Fb105f6A1F83a81838a57F4` |
| Delivery timeout | 3600 seconds |
| Deployer | `0xB6c8263A7ac17D1d451CA917596889B131ea4930` / `qor1kmyzvwn6c97363gu4yt4j6yfkyc75jfs7hs9v3` |
| Explorer | https://explore.qore.network |

