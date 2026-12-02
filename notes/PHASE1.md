# Loop — Phase 1 complete (2026-12-02 WAT)

## Stack verification: REAL (not invented)

| Item | Status | Evidence |
|------|--------|----------|
| docs.qorechain.io/workshop-3 | live | WebFetch 200 |
| docs.qorechain.io/qoreseal | live | WebFetch 200 |
| `create-qorechain-dapp` | npm 0.14.0 | templates: evm-solidity, fullstack-web (Vite), foundry, hardhat, viem-wagmi, cosmwasm — **no Next.js template**, so we used create-next-app + packages |
| `@qorechain/qoreseal` | npm **0.1.0** | Apache-2.0 |
| `@qorechain/qoresign` | npm **0.2.0** (workshop example pins 0.1.0; both exist) | |
| example repo | cloned → `/workspace/loop-ref` | workshop-3/01-qoreseal/seal.mjs |
| testnet `qorechain-diana` | live | REST returns `network: qorechain-diana` |
| EVM | **yes** (dual VM: EVM + CosmWasm Native) | `eth_chainId` → `0x2648` = **9800** |

### Testnet endpoints
- Cosmos chain id: `qorechain-diana`
- EVM chain id: `9800`
- REST: `https://api-testnet.qore.host`
- RPC: `https://rpc-testnet.qore.host`
- EVM JSON-RPC: `https://evm-testnet.qore.host`
- Faucet: `https://dashboard.qorechain.io/faucet` (sign-in, 100 QOR / 24h)
- Explorer: `https://explore.qore.network` (switch to Testnet)

### Real QoreSeal API (vs PRD guesses)
Offline (`@qorechain/qoreseal`):
- `generateSealKeys()` / `deriveSealKeys({ mnemonic, index })` / `sealKeysFromSeed`
- `recipientOf(keys)`
- `seal({ chainId, purpose, recipients, plaintext, mode? })` → Uint8Array envelope
- `open({ chainId, purpose, envelope, keys })` → plaintext
- `envelopeToText` / `envelopeFromText` / `parseEnvelope`
- `signRecipientCard` / `verifyRecipientCard`
- `buildRegisterKemKeyMessage`

Network (`@qorechain/qoreseal/network`):
- `sealToAddresses({ rest, chainId, purpose, recipients:[{address,card?}], plaintext })` ← **this is the real name** (PRD guessed correctly)
- `fetchKemKey` / `fetchMlkemPublicKey` / `resolveRecipient`

QoreSign (`@qorechain/qoresign`):
- `signHybrid`, `deriveClassicalKey`, `deriveCanonicalPqKey`, `addressFromPublicKey`, `buildRegisterPqKeyMessage`
- Network: `fetchPqKeyStatus`, `simulateTx`, `submitWithSignBytesFallback`, `broadcastTx`

**Note:** For marketplace "seal to buyer's address" you need the buyer to have registered their ML-KEM key on chain + a recipient card. Offline `seal`/`open` works without chain (used for Phase 1 proof).

## Crypto proof: PASSED
`npm run prove` → `scripts/prove-seal-open.mjs`
- Bob opens sealed plaintext ✓
- Eve / Alice (non-recipients) → `NOT_A_RECIPIENT` ✓
- Wrong purpose → `DECRYPTION_FAILED` ✓
- Mode: hybrid (ML-KEM-1024 + X25519), envelope ~1805 bytes

## Scaffold
- `/workspace/loop` — Next.js 15.2.4 App Router + TS + Tailwind + src/
- deps: `@qorechain/qoreseal@0.1.0`, `@qorechain/qoresign@0.2.0`, `viem@2`
- MIT LICENSE, `.gitignore` covers `.env*`, keys/, cards/, inbox/
- `.env.example` with public testnet URLs
- `npm run build` succeeds; default page only (no fake features)

## Next phase (contract + UI)
1. Write `LoopEscrow.sol` (list/buy/deliver/confirm/refund) + Foundry tests
2. Wire wallet (QoreX / MetaMask on chain 9800) + register KEM key + recipient card flow
3. Happy-path UI: list → buy → seal file to buyer → deliver CID/envelope → confirm → release
4. Deploy to diana only after user confirms; then GitHub push after user confirms

## Blockers / notes
- PRD path was private to the parent agent (subagent could not Read it); used parent summary + official docs/example.
- `create-qorechain-dapp` has no Next template — intentional manual Next scaffold.
- On-chain `sealToAddresses` needs faucet-funded accounts + MsgRegisterKEMKey (Phase 2).
- Do not push/deploy until user says so.
