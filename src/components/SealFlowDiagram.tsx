/**
 * Spatial diagram of the real Loop flow:
 * seller browser → ML-KEM-1024 seal → LoopEscrow (hash + pointer + payment) → buyer browser → release.
 * Pure SVG; the dashed "data in motion" strokes stop under prefers-reduced-motion (see globals.css).
 */
export function SealFlowDiagram({ className = "" }: { className?: string }) {
  const A = "rgb(var(--accent))";
  const A2 = "rgb(var(--accent-2))";
  const LINE = "rgb(var(--line-strong))";
  const INK = "rgb(var(--ink))";
  const MUTED = "rgb(var(--muted))";
  const FAINT = "rgb(var(--faint))";
  const mono = { fontFamily: "var(--font-mono), ui-monospace, monospace" } as const;

  // lattice points behind the seal node
  const lattice: { x: number; y: number; k: string }[] = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++) lattice.push({ x: 262 + c * 14 + (r % 2) * 7, y: 46 + r * 14, k: `${r}-${c}` });

  return (
    <svg
      viewBox="0 0 520 460"
      className={className}
      role="img"
      aria-labelledby="flow-title flow-desc"
    >
      <title id="flow-title">How a Loop sale moves</title>
      <desc id="flow-desc">
        The seller&apos;s browser seals the file with ML-KEM-1024. Only a hash, a ciphertext pointer and the locked
        payment sit on LoopEscrow. The buyer&apos;s browser opens the file, checks the hash and confirms, which releases
        the payment to the seller.
      </desc>
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={A} />
        </marker>
        <marker id="arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={A2} />
        </marker>
        <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgb(var(--surface-2))" stopOpacity="0.95" />
          <stop offset="1" stopColor="rgb(var(--bg))" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* ── seller browser ── */}
      <g>
        <rect x="16" y="28" width="196" height="118" rx="12" fill="url(#glass)" stroke={LINE} />
        <circle cx="32" cy="44" r="3" fill={LINE} />
        <circle cx="42" cy="44" r="3" fill={LINE} />
        <circle cx="52" cy="44" r="3" fill={LINE} />
        <text x="196" y="47" textAnchor="end" fontSize="10" fill={FAINT} style={mono}>seller browser</text>
        <rect x="32" y="62" width="40" height="50" rx="5" fill="none" stroke={MUTED} />
        <path d="M60 62 v10 h12" fill="none" stroke={MUTED} />
        <line x1="40" y1="84" x2="64" y2="84" stroke={FAINT} />
        <line x1="40" y1="92" x2="64" y2="92" stroke={FAINT} />
        <line x1="40" y1="100" x2="58" y2="100" stroke={FAINT} />
        <text x="84" y="78" fontSize="12" fill={INK} style={mono}>dataset.csv</text>
        <text x="84" y="96" fontSize="10" fill={MUTED} style={mono}>sha3 hash → chain</text>
        <text x="84" y="112" fontSize="10" fill={FAINT} style={mono}>stays on device</text>
      </g>

      {/* ── ML-KEM seal ── */}
      <g>
        {lattice.map((p) => (
          <circle key={p.k} cx={p.x} cy={p.y} r="1.3" fill={A} opacity="0.28" />
        ))}
        <g className="anim-orbit">
          <circle cx="296" cy="74" r="46" fill="none" stroke={A} strokeOpacity="0.25" strokeDasharray="2 5" />
        </g>
        <path
          d="M296 44 l26 15 v30 l-26 15 l-26 -15 v-30 z"
          fill="rgb(var(--bg))"
          stroke={A}
          strokeWidth="1.5"
        />
        <rect x="287" y="72" width="18" height="14" rx="2.5" fill="none" stroke={A} strokeWidth="1.5" />
        <path d="M290.5 72 v-4 a5.5 5.5 0 0 1 11 0 v4" fill="none" stroke={A} strokeWidth="1.5" />
        <text x="350" y="62" fontSize="12" fill={INK} style={mono}>ML-KEM-1024</text>
        <text x="350" y="78" fontSize="10" fill={MUTED} style={mono}>+ X25519 · QoreSeal</text>
        <text x="350" y="94" fontSize="10" fill={FAINT} style={mono}>sealed to buyer key</text>
      </g>

      {/* seller → seal */}
      <path d="M212 80 H262" fill="none" stroke={A} strokeWidth="1.5" className="anim-dash" markerEnd="url(#arr)" />

      {/* ── LoopEscrow on chain ── */}
      <g>
        <text x="120" y="208" fontSize="10" fill={FAINT} style={mono}>QoreChain diana · EVM 9800</text>
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect
              x={96 + i * 112}
              y="220"
              width="96"
              height="68"
              rx="10"
              fill="url(#glass)"
              stroke={i === 1 ? A : LINE}
              strokeWidth={i === 1 ? 1.5 : 1}
            />
            {i < 2 && <line x1={192 + i * 112} y1="254" x2={208 + i * 112} y2="254" stroke={LINE} strokeWidth="2" />}
          </g>
        ))}
        <text x="144" y="250" textAnchor="middle" fontSize="10" fill={MUTED} style={mono}>listing</text>
        <text x="144" y="266" textAnchor="middle" fontSize="10" fill={FAINT} style={mono}>hash · price</text>
        <text x="256" y="244" textAnchor="middle" fontSize="11" fill={INK} style={mono}>LoopEscrow</text>
        <text x="256" y="260" textAnchor="middle" fontSize="10" fill={MUTED} style={mono}>QOR locked</text>
        <text x="256" y="275" textAnchor="middle" fontSize="10" fill={FAINT} style={mono}>ptr + env hash</text>
        <text x="368" y="250" textAnchor="middle" fontSize="10" fill={MUTED} style={mono}>confirm</text>
        <text x="368" y="266" textAnchor="middle" fontSize="10" fill={FAINT} style={mono}>release</text>
      </g>

      {/* seal → escrow (ciphertext pointer + hash) */}
      <path d="M296 104 C296 150 268 170 262 214" fill="none" stroke={A} strokeWidth="1.5" className="anim-dash" markerEnd="url(#arr)" />
      <text x="304" y="168" fontSize="10" fill={MUTED} style={mono}>ciphertext only</text>

      {/* ── buyer browser ── */}
      <g>
        <rect x="292" y="330" width="212" height="112" rx="12" fill="url(#glass)" stroke={LINE} />
        <circle cx="308" cy="346" r="3" fill={LINE} />
        <circle cx="318" cy="346" r="3" fill={LINE} />
        <circle cx="328" cy="346" r="3" fill={LINE} />
        <text x="488" y="349" textAnchor="end" fontSize="10" fill={FAINT} style={mono}>buyer browser</text>
        <text x="308" y="376" fontSize="12" fill={INK} style={mono}>open with ML-KEM key</text>
        <text x="308" y="396" fontSize="10" fill={MUTED} style={mono}>expected = listing hash</text>
        <text x="308" y="412" fontSize="10" fill={MUTED} style={mono}>computed = sha3(opened)</text>
        <text x="308" y="430" fontSize="10" fill="rgb(var(--good))" style={mono}>✓ match → confirm</text>
      </g>

      {/* escrow → buyer */}
      <path d="M300 288 C312 300 340 310 366 328" fill="none" stroke={A} strokeWidth="1.5" className="anim-dash" markerEnd="url(#arr)" />

      {/* release back to seller */}
      <path
        d="M120 288 C100 360 160 420 286 400"
        fill="none"
        stroke={A2}
        strokeOpacity="0.8"
        strokeWidth="1.5"
        className="anim-dash"
        markerStart="url(#arr2)"
      />
      <text x="40" y="350" fontSize="10" fill={A2} style={mono}>payment released</text>
      <text x="40" y="364" fontSize="10" fill={FAINT} style={mono}>to seller</text>

      {/* outsider */}
      <g opacity="0.85">
        <circle cx="470" cy="176" r="14" fill="none" stroke={FAINT} strokeDasharray="2 3" />
        <path d="M463 169 l14 14 M477 169 l-14 14" stroke="rgb(var(--bad))" strokeOpacity="0.8" />
        <text x="470" y="206" textAnchor="middle" fontSize="10" fill={FAINT} style={mono}>outsider</text>
        <text x="470" y="219" textAnchor="middle" fontSize="10" fill={FAINT} style={mono}>can&apos;t open</text>
      </g>
    </svg>
  );
}
