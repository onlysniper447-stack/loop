# Loop

Loop is a post-quantum confidential data marketplace on QoreChain Diana testnet (`qorechain-diana`, EVM chain ID `9800`). Sellers commit a file's SHA3-256 hash on-chain in `LoopEscrow.sol`, seal the file to the buyer's hybrid ML-KEM-1024 + X25519 recipient card via `@qorechain/qoreseal`, and sign deliveries with `@qorechain/qoresign`; buyers verify the decrypted plaintext locally before confirming, disputing within the review window, or letting escrow auto-release.

## Stack

- **Web:** Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS 3, `viem`
- **Post-quantum crypto:** `@qorechain/qoreseal` (ML-KEM-1024 + X25519 hybrid), `@qorechain/qoresign` (ML-DSA-87 / recipient cards)
- **Contracts:** Solidity `0.8.24` + Foundry (`contracts/src/LoopEscrow.sol`)
- **Runtime:** Node.js `22.x` (pinned in `package.json` `engines`)

## Setup

```bash
# 1. Install web dependencies
npm ci

# 2. Copy environment variables
cp .env.example .env.local

# 3. Run offline crypto proof & Foundry contract tests
npm run prove
npm run test:contracts

# 4. Start local dev server (http://localhost:3000)
npm run dev
```

Foundry (`forge`) is required to build and test contracts under `contracts/`.

## Environment variables

Defined in `.env.example` (public endpoints only; never commit secrets or `.env.local`):

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_QORE_CHAIN_ID` | Yes | Cosmos chain ID (`qorechain-diana`) |
| `NEXT_PUBLIC_QORE_EVM_CHAIN_ID` | Yes | EVM chain ID (`9800`) |
| `NEXT_PUBLIC_QORE_REST` | Yes | QoreChain REST endpoint |
| `NEXT_PUBLIC_QORE_RPC` | Yes | QoreChain Tendermint RPC endpoint |
| `NEXT_PUBLIC_QORE_EVM_RPC` | Yes | QoreChain EVM JSON-RPC endpoint |
| `NEXT_PUBLIC_QORE_EXPLORER` | Yes | Block explorer base URL |
| `NEXT_PUBLIC_QORE_FAUCET` | Optional | Testnet faucet URL |
| `NEXT_PUBLIC_LOOP_ESCROW_ADDRESS` | Yes | Deployed `LoopEscrow` contract address |

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start Next.js dev server (Turbopack) |
| `npm run build` | Production Next.js build |
| `npm run start` | Start production Next.js server |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm run prove` | Run offline ML-KEM-1024 seal→open proof |
| `npm run test:contracts` | Run Foundry tests (`cd contracts && forge test`) |
| `npm test` | Run offline proof and Foundry contract tests |
| `npm run deploy:escrow:dry` | Dry-run `DeployLoopEscrow` Foundry script against Diana testnet |

## Deploy notes

### Web app
- Deploy on Vercel or Netlify with Node `22.x` and `npm run build`.
- Configure the `NEXT_PUBLIC_*` variables from `.env.example`, including `NEXT_PUBLIC_LOOP_ESCROW_ADDRESS`.
- Note: `src/lib/blobStore.ts` stores cards, metadata, and ciphertext blobs in `/tmp/loop` + in-memory cache (ephemeral on serverless instances); replace with durable object storage before production.

### Contracts (`LoopEscrow.sol`)
1. Fund the deployer from https://dashboard.qorechain.io/faucet.
2. Dry-run with `npm run deploy:escrow:dry`.
3. Broadcast (explicit confirmation required):

```bash
cd contracts
forge script script/DeployLoopEscrow.s.sol:DeployLoopEscrow \
  --rpc-url https://evm-testnet.qore.host --broadcast --private-key "$DEPLOYER_KEY"
# optional overrides: DELIVERY_TIMEOUT, REVIEW_WINDOW (seconds), LOOP_ARBITER (address)
```

### Current Diana testnet deployment

| Item | Value |
|------|-------|
| Chain ID | `9800` (`0x2648`) |
| LoopEscrow v2 | `0xcDbdaaD6E81425F3e45b47377052Af10Ec9548C8` |
| v2 deploy tx | `0x0a07f0c10e39c1549d2c91816001ce55f180ed4ec3230c23f5c59f16bf925c1d` (block 11165673) |
| Delivery timeout / Review window | 3600s / 3600s |
| Arbiter (testnet) | `0xB6c8263A7ac17D1d451CA917596889B131ea4930` |
| Explorer | https://explore.qore.network |

## Trust model & limits

- **Commit → verify → confirm, dispute, or auto-release:** seller commits `plaintextHash` at listing; buyer decrypts off-chain and confirms or disputes within `reviewWindow`. Silence auto-releases via `release()`; non-delivery refunds via `refund()` after `deliveryTimeout`.
- QoreSeal protects **content** only — addresses, amounts, timing, and envelope size are public.
- The testnet `arbiter` is a single trusted address with no dispute expiry.
- Local demo identities store mnemonics in `localStorage`; use throwaway testnet mnemonics only.

## License

MIT
