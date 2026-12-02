# Loop — Product Requirements Document

**A post-quantum confidential data marketplace on QoreChain**

| | |
|---|---|
| Hackathon | Build Before Q-Day (QoreChain Developer Fest) |
| Category | Encrypted Apps (1st $1,500 · 2nd $750) |
| Extra awards to target | Best AI-Native Build ($500), Regional: Middle East & Africa ($200), Top-Quality ($250), People's Choice |
| Deadline | 2 Dec 2026, 23:59 UTC = **3 Dec 2026, 00:59 WAT** (project goes read-only; no submit button) |
| Network | QoreChain testnet `qorechain-diana` (test QOR, no value) |
| Builder | Sniper (@Boy1Sniper), Nigeria |
| License | MIT or Apache-2.0 (required) |

---

## 1. Summary
Loop lets people sell private data (datasets, reports, research, documents) without ever exposing it to the platform, the chain, or anyone who hasn't paid. The seller encrypts the file **in their own browser** to the buyer's QoreChain address using **ML-KEM-1024** post-quantum encryption (via QoreSeal). Payment sits in an escrow contract and is released when the sealed file is delivered. Only the buyer's key can open it, today and after Q-Day.

**One-liner:** "Sell data, not your secrets. Loop seals every file to its buyer with post-quantum encryption."

## 2. Problem
- Data marketplaces today make you trust a middleman who can see, leak, or resell your data.
- Files encrypted with classical crypto (RSA/ECC) can be harvested now and decrypted later once quantum computers arrive ("harvest now, decrypt later").
- Buyers have no on-chain proof of what they paid for or that it was delivered.

## 3. Solution
- **Encrypt to an address:** every Loop user publishes an ML-KEM-1024 encryption key on chain (QoreChain KEM key registry). To sell to someone, you only need their `qor1...` address.
- **Key binding:** each account signs a recipient card with its signing keys (ML-DSA), so nobody can swap in a fake encryption key.
- **Client-side only:** encryption and decryption happen in the browser. Loop's backend/storage only ever holds ciphertext.
- **Escrow:** buyer funds escrow, seller delivers the sealed file pointer, buyer confirms, funds release.
- **Integrity:** listing stores a SHA3/SHA-256 hash of the plaintext; the buyer checks it after decrypting. The seller signs the envelope with QoreSign (`signMessage`), because QoreSeal envelopes are not signed by default.

## 4. Goals and non-goals
**Goals (for the hackathon)**
1. Meet every Encrypted Apps requirement: ML-KEM-1024 encryption, registered recipient keys, ML-DSA key binding, client-side encryption/decryption.
2. One complete happy path on testnet: list → buy → seal → deliver → decrypt → release.
3. Pass all submission checks (repo, license, README, cover image, ≤3-min video, testnet addresses, commits during the fest).

**Non-goals (say so in the README)**
- Hiding who trades with whom or how much (QoreSeal protects content only; addresses, amounts, timing, envelope size and recipient count are public).
- Proving data quality before purchase (no ZK proofs; the preview + hash is the trust signal).
- Disputes/arbitration, ratings, fiat payments, mainnet.

## 5. Users
- **Seller:** a researcher, analyst, alpha caller or business with a private dataset or report.
- **Buyer:** a trader, startup or researcher who wants the data and proof it was delivered.
- **Auditor (optional):** a third party who can be given view access to a sale.

## 6. User stories (MVP)
1. As a user, I connect QoreX and **register my encryption key** so others can seal files to me.
2. As a seller, I **create a listing**: title, description, public preview/sample, price in test QOR, file hash.
3. As a buyer, I **browse listings** and **buy** one, which locks my payment in escrow.
4. As a seller, I see the pending order, and my browser **seals the file to the buyer's address**, uploads the ciphertext, signs it, and posts the pointer on chain.
5. As a buyer, I **download and decrypt** in my browser, see the hash match, and **confirm** to release the payment.
6. As anyone else, if I grab the ciphertext, I **cannot open it** (shown in the demo).

**Stretch (only if time remains)**
- Auditor key added to the same envelope (QoreSeal supports multi-recipient, 1–1,024 readers).
- Refund if the seller doesn't deliver before a timeout.
- Key rotation demo (old purchases still open).
- Post-quantum signature check on delivery using the `pqcVerify` precompile.

## 7. Functional requirements
| ID | Requirement | Priority |
|---|---|---|
| F1 | Connect QoreX wallet on `qorechain-diana` | Must |
| F2 | Register ML-KEM-1024 key + ML-DSA-bound recipient card on chain | Must |
| F3 | Look up a recipient's encryption key by address | Must |
| F4 | Create listing (metadata, preview, price, plaintext hash) | Must |
| F5 | Buy listing → funds locked in escrow contract | Must |
| F6 | Seller seals file to buyer client-side (`sealToAddresses`, hybrid mode) | Must |
| F7 | Seller signs envelope (QoreSign `signMessage`) | Must |
| F8 | Ciphertext stored off-chain; pointer + envelope hash recorded on chain | Must |
| F9 | Buyer decrypts client-side and verifies plaintext hash + seller signature | Must |
| F10 | Buyer confirms → escrow releases to seller | Must |
| F11 | "Outsider can't open it" check in UI | Should |
| F12 | Auditor recipient, timeout refund, key rotation | Could |

## 8. Architecture
```
Browser (Next.js)
 ├─ QoreX wallet connect
 ├─ @qorechain/qoreseal  → seal / open (ML-KEM-1024 + X25519 hybrid, AES-256-GCM payload)
 ├─ @qorechain/qoresign  → recipient card, signMessage
 └─ hashing (plaintext hash shown on listing)
        │ ciphertext only
        ▼
Storage (ciphertext only): Vercel Blob / IPFS / simple API
        │ pointer + envelope hash
        ▼
QoreChain testnet (qorechain-diana)
 ├─ KEM key registry (QoreChain's, used as-is)
 └─ LoopEscrow.sol (EVM): list, buy, deliver(pointer, hash), confirm, (refund)
```

**Escrow contract (LoopEscrow) — minimal interface**
- `createListing(price, plaintextHash, metadataURI) → listingId`
- `buy(listingId)` payable → orderId (status: Paid)
- `deliver(orderId, ciphertextPointer, envelopeHash)` seller only (status: Delivered)
- `confirm(orderId)` buyer only → pays seller (status: Complete)
- `refund(orderId)` buyer, after timeout if not delivered (stretch)
- Events for every step (used by the UI and the demo).

**Starting points (from QoreChain docs)**
- Scaffold: `create-qorechain-dapp`
- Encryption example: `github.com/qorechain/build-before-qday`, folder `workshop-3/01-qoreseal`
- Docs: https://docs.qorechain.io/build-before-qday/workshop-3/ and https://docs.qorechain.io/developer-tools/qoreseal/

> Note: exact function signatures should be taken from the Workshop 3 code and QoreSeal docs while building; this PRD only names functions the docs mention (`sealToAddresses`, `signMessage`, `pqcVerify`).

## 9. Security and privacy
- Plaintext never leaves the seller's or buyer's browser.
- Hybrid mode (ML-KEM-1024 + X25519) only; never fall back to classical-only.
- Recipient key always checked against its ML-DSA-signed recipient card before sealing.
- Envelope signed by the seller; buyer verifies signature + plaintext hash before confirming.
- Associated data on each envelope: `orderId` + buyer address, so an envelope can't be replayed into another order.
- README states the limits from Section 4 plainly (judges reward honest threat models).

## 10. Build plan for tonight (≈7 hours left, WAT)
| Time (WAT) | Work |
|---|---|
| 18:00–18:30 | Confirm registration (GitHub, X, QoreX testnet address); create project page; pick **Encrypted Apps**, country **Nigeria**, tick **AI-native** |
| 18:30–19:15 | Scaffold with `create-qorechain-dapp`; fork Workshop 3 QoreSeal example; get one seal/open working locally |
| 19:15–20:30 | Write + deploy `LoopEscrow.sol` to testnet (list, buy, deliver, confirm) with a few tests |
| 20:30–22:00 | UI: register key, listing page, buy, seller "seal & deliver", buyer "decrypt & confirm" |
| 22:00–22:45 | End-to-end run on testnet with two accounts; outsider-can't-open check |
| 22:45–23:30 | README, `AI_USAGE.md`, cover image, record ≤3-min video |
| 23:30–00:30 | Final push, testnet addresses on project page, check everything is public |
| **00:59** | **Deadline: project locks** |

Cut order if behind: refund → auditor → outsider check UI (keep it in the video via script) → polish.

## 11. Submission checklist
- [ ] Every team member registered (GitHub, X, QoreX testnet address)
- [ ] Public GitHub repo, MIT or Apache-2.0 LICENSE file
- [ ] Commits made during the fest
- [ ] README: what Loop does, how QoreSeal/ML-KEM/ML-DSA are used, architecture, how to run, testnet addresses, limits, credits for kits/libraries
- [ ] `AI_USAGE.md`: AI workflow, what was generated, what you did by hand
- [ ] Cover image
- [ ] Video ≤ 3 minutes
- [ ] Testnet contract + account addresses on the project page
- [ ] Category: Encrypted Apps · Country: Nigeria · AI-native ticked

## 12. Demo video script (≤3 min)
1. **0:00–0:20 Hook:** "Every data marketplace can read your data. And today's encryption won't survive quantum computers. Loop fixes both."
2. **0:20–0:45:** Alice and Bob connect QoreX and register post-quantum encryption keys.
3. **0:45–1:15:** Alice lists "Nigeria DeFi wallet dataset" with a preview, price and hash.
4. **1:15–1:45:** Bob buys; escrow holds the test QOR (show tx).
5. **1:45–2:15:** Alice clicks Seal & Deliver; file is ML-KEM-1024-encrypted in her browser to Bob's address; pointer goes on chain.
6. **2:15–2:40:** Bob decrypts, hash matches, confirms; Alice gets paid. Eve tries to open it and fails.
7. **2:40–3:00:** Limits + what's next (auditor keys, refunds, mainnet).

## 13. Success criteria
- Full happy path works on `qorechain-diana` with two real accounts.
- All four Encrypted Apps requirements visibly met and explained in the README.
- All submission checks pass on 3–5 Dec.
- Score ≥ 70/100 (keeps Top-Quality award in play).

## 14. Risks
| Risk | Mitigation |
|---|---|
| Not enough time | Fork Workshop 3, ship the happy path only, cut stretch items |
| SDK/wallet issues on testnet | Test seal/open first, before UI work |
| Registration incomplete | Do it first, before coding |
| Large files | Cap file size for the demo (e.g. a small CSV) |

## 15. After the hackathon
- Follow-on grants in QOR are available from Jan 2027 (Community Grant up to $5,000 for intermediate/special-award projects).
- Roadmap: auditor/view keys, refunds and disputes, seller reputation, mainnet (`qorechain-vladi`), sealed-bid pricing for exclusive datasets.

---
*Sources: https://build.qorechain.io/prizes · https://build.qorechain.io/rules · https://docs.qorechain.io/build-before-qday/workshop-3/ · https://docs.qorechain.io/developer-tools/qoreseal/ (checked 2 Dec 2026). The organiser says rules and prizes may still change until the end of the event.*
