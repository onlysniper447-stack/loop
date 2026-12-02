import Link from "next/link";
import { escrowAddress, explorerAddress } from "@/lib/chain";

const DEPLOYED_ESCROW = "0xA3B5129F46B347a37Fb105f6A1F83a81838a57F4";

const steps = [
  {
    title: "Register your key",
    body: "Generate a local demo key or connect QoreX, then publish a recipient card. Sellers need that card to seal a file to you.",
  },
  {
    title: "Seller lists",
    body: "Only the SHA3-256 hash and public metadata (title, description, preview) go on chain. The file stays in the seller's browser until a buyer pays.",
  },
  {
    title: "Buyer locks payment",
    body: "The buyer purchases the listing. Test QOR is locked in LoopEscrow — it is not sent to the seller yet.",
  },
  {
    title: "Seller seals and delivers",
    body: "The seller seals the file to the buyer's ML-KEM-1024 key (QoreSeal hybrid with X25519) and posts the ciphertext to the order.",
  },
  {
    title: "Buyer decrypts and confirms",
    body: "The buyer opens the envelope, checks the plaintext hash, and confirms. Escrow then releases payment to the seller.",
  },
];

export default function HomePage() {
  const escrow = escrowAddress() ?? DEPLOYED_ESCROW;

  return (
    <div className="space-y-16">
      <section className="mx-auto max-w-2xl space-y-6 text-center">
        <a
          href="https://build.qorechain.io"
          target="_blank"
          rel="noreferrer"
          className="mx-auto inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-200 hover:border-cyan-300/60"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
          Built for QoreChain · Build Before Q-Day
        </a>
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-300 to-violet-400 text-3xl font-bold text-slate-950">
          L
        </span>
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-white md:text-5xl">
            Sell data, not your secrets.
          </h1>
          <p className="text-base leading-relaxed text-slate-300 md:text-lg">
            A post-quantum data market on QoreChain: list a file, lock payment in escrow, and seal delivery to the
            buyer with ML-KEM-1024. The platform never sees plaintext.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link href="/market" className="btn-primary">
            Open Loop
          </Link>
          <Link href="/demo" className="btn-ghost">
            Outsider demo
          </Link>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-lg font-semibold text-white">How it works</h2>
        <ol className="space-y-3">
          {steps.map((step, i) => (
            <li key={step.title} className="panel flex gap-4 p-5">
              <span className="mono shrink-0 text-sm text-cyan-300">0{i + 1}</span>
              <div>
                <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="panel p-6">
          <h2 className="text-sm font-semibold text-white">What&apos;s on chain</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-400">
            <li>Seller and buyer addresses, price, order state, and timing.</li>
            <li>SHA3-256 plaintext hash plus public metadata (title, description, preview, filename).</li>
            <li>Ciphertext size and storage reference — not the file contents.</li>
            <li>QoreSeal protects content only. There are no ZK quality proofs; preview and hash are the trust signal.</li>
          </ul>
        </div>
        <div className="panel p-6">
          <h2 className="text-sm font-semibold text-white">What stays private</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-400">
            <li>The plaintext file never leaves the seller&apos;s browser unsealed.</li>
            <li>Sealing and opening happen in the browser with hybrid ML-KEM-1024 + X25519.</li>
            <li>Local demo keys and seal material stay in that browser. Use throwaway testnet mnemonics only.</li>
          </ul>
        </div>
      </section>

      <footer className="flex flex-col items-center gap-2 border-t border-slate-800/80 pt-8 text-xs text-slate-500">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <a
            href="https://github.com/onlysniper447-stack/loop"
            target="_blank"
            rel="noreferrer"
            className="hover:text-cyan-200"
          >
            GitHub
          </a>
          <a
            href={explorerAddress(escrow)}
            target="_blank"
            rel="noreferrer"
            className="mono hover:text-cyan-200"
          >
            {escrow}
          </a>
          <span>Testnet only</span>
        </div>
        <p>Built for QoreChain Build Before Q-Day · Encrypted Apps</p>
      </footer>
    </div>
  );
}
