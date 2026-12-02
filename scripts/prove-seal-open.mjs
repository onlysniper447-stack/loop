/**
 * Offline ML-KEM-1024 seal -> open proof using real @qorechain/qoreseal.
 * No network. Three keypairs: Alice (seller/sender), Bob (buyer/recipient), Eve (outsider).
 */
import {
  generateSealKeys,
  seal,
  open,
  recipientOf,
  envelopeToText,
  parseEnvelope,
  isQoreSealError,
} from "@qorechain/qoreseal";

const CHAIN_ID = "qorechain-diana";
const PURPOSE = "loop-marketplace";
const PLAINTEXT = new TextEncoder().encode(
  "Loop demo payload: confidential research brief #42 — QOR escrow unlock code ALPHA-9"
);

const alice = generateSealKeys(); // sender (not a recipient)
const bob = generateSealKeys();   // intended buyer
const eve = generateSealKeys();   // outsider

console.log("keys.alice.mlkemPk.len =", alice.mlkemPublicKey.length);
console.log("keys.bob.mlkemPk.len   =", bob.mlkemPublicKey.length);
console.log("keys.eve.mlkemPk.len   =", eve.mlkemPublicKey.length);

const envelope = seal({
  chainId: CHAIN_ID,
  purpose: PURPOSE,
  recipients: [recipientOf(bob)],
  plaintext: PLAINTEXT,
  // hybrid is default: ML-KEM-1024 + X25519
});

const parsed = parseEnvelope(envelope);
console.log("envelope.bytes =", envelope.length);
console.log("envelope.mode  =", parsed.mode);
console.log("envelope.entries =", parsed.entries.length);
console.log("envelope.text.prefix =", envelopeToText(envelope).slice(0, 20));

// Bob opens — must succeed and match plaintext
const opened = open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: bob });
const openedText = new TextDecoder().decode(opened);
const match = openedText === new TextDecoder().decode(PLAINTEXT);
console.log("bob.open.ok =", match);
console.log("bob.open.text =", JSON.stringify(openedText));

// Eve cannot open
let eveBlocked = false;
let eveCode = null;
try {
  open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: eve });
} catch (err) {
  eveBlocked = isQoreSealError(err);
  eveCode = err?.code ?? String(err);
}
console.log("eve.blocked =", eveBlocked, "code =", eveCode);

// Alice (sender, not a recipient) cannot open either
let aliceBlocked = false;
let aliceCode = null;
try {
  open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: alice });
} catch (err) {
  aliceBlocked = isQoreSealError(err);
  aliceCode = err?.code ?? String(err);
}
console.log("alice.blocked =", aliceBlocked, "code =", aliceCode);

// Wrong purpose must fail
let purposeBlocked = false;
try {
  open({ chainId: CHAIN_ID, purpose: "wrong-purpose", envelope, keys: bob });
} catch (err) {
  purposeBlocked = true;
  console.log("wrongPurpose.code =", err?.code ?? String(err));
}
console.log("wrongPurpose.blocked =", purposeBlocked);

if (!match || !eveBlocked || !aliceBlocked || !purposeBlocked) {
  console.error("PROOF FAILED");
  process.exit(1);
}
console.log("PROOF OK: seal->open round-trip with ML-KEM-1024 hybrid; outsider cannot open.");
