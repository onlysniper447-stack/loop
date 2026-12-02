import Link from "next/link";
import { escrowAddress, explorerAddress } from "@/lib/chain";
import { LoopMark } from "@/components/LoopMark";
import { SealFlowDiagram } from "@/components/SealFlowDiagram";
import { LiveChainChip } from "@/components/LiveChainChip";
import { DEPLOYED_ESCROW, REPO_URL } from "@/components/SiteFooter";
import { IconCheck, IconKey, IconList, IconLock, IconSeal } from "@/components/StepIcons";
import { EscrowRulesPanel } from "@/components/EscrowRules";

const steps = [
  {
    icon: IconKey,
    who: "Both",
    title: "Register a key",
    body: "Generate a Loop demo key or connect QoreX, then publish a recipient card so sellers can seal to you.",
  },
  {
    icon: IconList,
    who: "Seller",
    title: "List the file",
    body: "The seller commits the file's SHA3-256 hash on chain with public metadata. The file itself stays in their browser.",
  },
  {
    icon: IconLock,
    who: "Buyer",
    title: "Lock payment",
    body: "Buying locks test QOR in LoopEscrow. The seller can't touch it yet.",
  },
  {
    icon: IconSeal,
    who: "Seller",
    title: "Seal & deliver",
    body: "The file is sealed to the buyer's ML-KEM-1024 key and only the ciphertext pointer is posted.",
  },
  {
    icon: IconCheck,
    who: "Buyer",
    title: "Check, then confirm or dispute",
    body: "The buyer decrypts and compares the hash to the commitment. Match: confirm and the seller is paid. Mismatch: dispute within the review window.",
  },
];

const examples = [
  {
    title: "Lagos FX street-rate dataset",
    format: "Weekly CSV",
    body: "Parallel-market naira rates gathered across Lagos markets. The preview shows a week of sample rows; buyers get the full year.",
  },
  {
    title: "Audited smart-contract findings",
    format: "PDF report, pre-disclosure",
    body: "A security report shared with the protocol team before public disclosure, so it can't leak from a shared drive or inbox.",
  },
];

export default function HomePage() {
  const escrow = escrowAddress() ?? DEPLOYED_ESCROW;

  return (
    <div className="space-y-28 pb-8 md:space-y-36">
      {/* ── Hero ── */}
      <section className="relative grid items-center gap-10 lg:grid-cols-12 lg:gap-6">
        <div className="lattice pointer-events-none absolute -left-10 -top-6 hidden h-40 w-56 opacity-40 [mask-image:radial-gradient(closest-side,black,transparent)] lg:block" />
        <div className="relative space-y-7 lg:col-span-6 lg:pr-6">
          <a
            href="https://build.qorechain.io"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-medium text-accent-strong hover:border-accent/60"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
            Built for QoreChain · Build Before Q-Day
          </a>
          <h1 className="font-display text-[3.25rem] leading-[0.95] tracking-[-0.025em] text-ink sm:text-display-md xl:text-display-lg">
            Sell data,
            <br />
            <em className="text-accent">not your secrets.</em>
          </h1>
          <p className="max-w-md text-base leading-relaxed text-muted md:text-lg">
            List a file, lock payment in escrow, and seal delivery to the buyer with post-quantum ML-KEM-1024. Loop never
            sees the plaintext.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/market" className="btn-primary px-5 py-3 text-base">
              Open Loop
            </Link>
            <Link href="/demo" className="btn-ghost px-5 py-3 text-base">
              Try the outsider demo
            </Link>
          </div>
          <LiveChainChip />
        </div>
        <div className="relative lg:col-span-6 lg:-mr-6">
          <div className="absolute inset-6 -z-10 rounded-[40px] bg-accent/[0.06] blur-3xl" aria-hidden />
          <SealFlowDiagram className="h-auto w-full" />
        </div>
      </section>

      {/* ── Q-Day callout (offset, asymmetric) ── */}
      <section className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-3 md:pt-2">
          <p className="eyebrow">Why this matters</p>
          <p className="mt-2 font-display text-3xl italic text-ink">after Q-Day</p>
        </div>
        <div className="relative md:col-span-8 md:col-start-5">
          <div className="border-l-2 border-accent/50 pl-6">
            <p className="text-lg leading-relaxed text-ink/90 md:text-xl">
              Anyone can record encrypted traffic today and sit on it. Most of it is protected by classical key exchange,
              which a large enough quantum computer is expected to break — so a file you sell today could be opened years
              from now.
            </p>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Loop seals each delivery with ML-KEM-1024 (hybrid with X25519), a NIST post-quantum standard. Ciphertext
              that gets recorded on the way stays closed.
            </p>
          </div>
        </div>
      </section>

      {/* ── How it works: timeline ── */}
      <section aria-labelledby="how" className="space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="how" className="font-display text-display-sm text-ink">
            How it works
          </h2>
          <p className="max-w-sm text-sm text-muted">Five steps, two browsers, one escrow contract. Nothing readable leaves a device.</p>
        </div>
        <ol className="relative grid gap-8 md:grid-cols-5 md:gap-4">
          <div
            aria-hidden
            className="absolute bottom-2 left-[19px] top-2 w-px bg-gradient-to-b from-accent/50 via-line to-transparent md:bottom-auto md:left-6 md:right-6 md:top-[19px] md:h-px md:w-auto md:bg-gradient-to-r"
          />
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <li key={s.title} className={`relative flex gap-4 md:block ${i % 2 === 1 ? "md:pt-10" : ""}`}>
                <span className="relative z-[1] flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-bg text-accent">
                  <Icon />
                </span>
                <div className="md:mt-5">
                  <div className="font-mono text-2xs uppercase tracking-[0.18em] text-faint">
                    0{i + 1} · {s.who}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-ink">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <EscrowRulesPanel className="md:ml-[16.666%]" />
      </section>

      {/* ── Examples ── */}
      <section className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-4">
          <h2 className="font-display text-display-sm text-ink">What you might list</h2>
          <p className="mt-3 text-sm text-muted">
            Two examples of the kind of file Loop is built for. These are illustrations, not live listings —{" "}
            <Link href="/market" className="text-accent hover:text-accent-strong">
              the market
            </Link>{" "}
            shows what&apos;s actually on chain.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 md:col-span-8">
          {examples.map((e, i) => (
            <article key={e.title} className={`panel p-6 ${i === 1 ? "sm:translate-y-8" : ""}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-2xs uppercase tracking-[0.18em] text-faint">Example</span>
                <span className="chip">{e.format}</span>
              </div>
              <h3 className="mt-4 font-display text-2xl leading-tight text-ink">{e.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{e.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ── On chain vs private ── */}
      <section className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-2">
        <div className="bg-bg/90 p-7">
          <h2 className="eyebrow">Public on chain</h2>
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-muted">
            <li>Seller and buyer addresses, price, order state and timing.</li>
            <li>The SHA3-256 plaintext hash and public metadata: title, description, preview, filename.</li>
            <li>A ciphertext pointer and envelope hash — never the file contents.</li>
            <li>
              No ZK quality proofs. The preview and the hash are the trust signal, so keep previews honest.
            </li>
          </ul>
        </div>
        <div className="relative bg-bg/90 p-7">
          <div className="lattice pointer-events-none absolute right-0 top-0 h-28 w-28 opacity-30 [mask-image:radial-gradient(closest-side,black,transparent)]" />
          <h2 className="eyebrow text-accent-2">Stays private</h2>
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-muted">
            <li>The plaintext never leaves the seller&apos;s browser unsealed.</li>
            <li>Sealing and opening run in the browser with hybrid ML-KEM-1024 + X25519.</li>
            <li>Demo keys live in this browser only. Use throwaway testnet keys — never a real mnemonic.</li>
          </ul>
        </div>
      </section>

      {/* ── Trust strip ── */}
      <section className="flex flex-col gap-6 rounded-2xl border border-line bg-surface p-7 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <LoopMark size={44} />
          <div>
            <div className="font-display text-2xl text-ink">Verify it yourself</div>
            <p className="text-sm text-muted">Open source, deployed on QoreChain diana testnet.</p>
          </div>
        </div>
        <dl className="grid gap-2 text-sm md:text-right">
          <div>
            <dt className="sr-only">Escrow contract</dt>
            <dd>
              <a
                href={explorerAddress(escrow)}
                target="_blank"
                rel="noreferrer"
                className="break-all font-mono text-xs text-accent hover:text-accent-strong"
              >
                LoopEscrow {escrow} ↗
              </a>
            </dd>
          </div>
          <div>
            <dt className="sr-only">Source</dt>
            <dd>
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-ink hover:text-accent-strong">
                github.com/onlysniper447-stack/loop ↗
              </a>
            </dd>
          </div>
          <div>
            <dd className="text-xs font-medium text-warn">Testnet only — QOR has no value</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
