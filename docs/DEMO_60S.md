# Loop — 60-second demo script

**Goal:** one real run on QoreChain diana testnet: seller lists → buyer buys → seller seals & delivers → buyer decrypts, sees **✓ Match**, confirms → outsider can't open.

## Before you hit record (not in the video)

1. **Two browsers.** A = Chrome (seller). B = Chrome Incognito or another browser (buyer). Each keeps its own key.
2. In **both**: open the site → **Keys** → **Generate Loop demo key** → copy the **EVM address** → fund it with ~1 test QOR from the faucet (or send from QoreX). Refresh until the balance shows.
3. In **B (buyer)**: **Keys** → **Publish recipient card** → shows *Published ✓*.
4. Make a tiny safe file, e.g. `lagos-fx-sample.csv`:
   ```
   date,market,buy,sell
   2026-12-01,Ikeja,1612,1630
   ```
   No real names in the filename; title, description and filename are public on chain.
5. Screen: 1280×720 or larger, browser zoom 100%, both windows side by side if you can.

> The seller's file lives in that tab's session. List and deliver from the **same tab** in browser A.

## The run (≈60 s)

| Time | Where | Click | Say |
|------|-------|-------|-----|
| 0:00–0:06 | A · landing | Show hero, then click **Open Loop** | "Loop is a post-quantum data market on QoreChain. Sell data, not your secrets." |
| 0:06–0:16 | A · Sell | **Sell** → **Lagos FX street-rate dataset** example → choose `lagos-fx-sample.csv` → price `0.01` → **List on LoopEscrow** | "The seller lists a file. Only its SHA3-256 hash goes on chain as a commitment. The file never leaves this browser." |
| 0:16–0:24 | B · Market | **Market** → open the listing → point at **Seller's commitment** → **Buy — lock payment in escrow** | "The buyer sees the committed hash and pays. The money is locked in the LoopEscrow contract, not sent to the seller." |
| 0:24–0:34 | A · Orders | **Orders** → the order marked *Your move* → **Seal & deliver** (stepper runs) | "The seller's browser seals the file to the buyer's ML-KEM-1024 key, signs it, and posts only ciphertext." |
| 0:34–0:48 | B · Orders | **Orders** → order → **Decrypt & verify** → show the **✓ Match** panel (expected vs computed) → **Confirm & release escrow** | "The buyer decrypts locally and checks the hash against the seller's commitment. It matches, so they release payment. A mismatch would let them dispute within the one-hour window; silence auto-releases to the seller." |
| 0:48–0:56 | A or B · Outsider demo | **Outsider demo** → **Run seal → open → outsider check** | "And anyone else? A third key gets NOT_A_RECIPIENT. Recorded ciphertext stays closed, even after Q-Day." |
| 0:56–1:00 | landing footer | Point at **LoopEscrow address ↗** and **Testnet only** | "Open source, live on diana testnet. That's Loop." |

## If something goes wrong on camera

- *"Not enough test QOR"* → faucet, wait a few seconds, retry.
- *"Buyer hasn't published a recipient card"* → B: **Keys → Publish recipient card**, then A retries **Seal & deliver**.
- *"The file isn't in this browser"* → you delivered from a different tab; re-list in the tab you'll deliver from.
- *QoreX "coin 118" error* → click **Use a Loop demo key** in the error panel.

## Optional 15-second cut-in: the dispute path

Only if you have a second order: in B, the order page shows **Auto-release in …** under *Review window*. Say: "If the hash had not matched, this button disputes it on chain with the buyer's computed hash, the payment freezes, and the testnet arbiter decides. If the buyer does nothing for an hour, anyone can release the payment to the seller."
