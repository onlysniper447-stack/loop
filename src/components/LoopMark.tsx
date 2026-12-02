/**
 * Loop mark: a closed ring drawn as lattice points, with one sealed point
 * inside. Reads as "a loop" and nods to lattice-based (ML-KEM) cryptography.
 */
export function LoopMark({ size = 32, className = "", title }: { size?: number; className?: string; title?: string }) {
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return { x: 16 + Math.cos(a) * 10.5, y: 16 + Math.sin(a) * 10.5, i };
  });
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <circle cx="16" cy="16" r="10.5" stroke="rgb(var(--accent))" strokeOpacity="0.35" strokeWidth="1" />
      <path
        d="M16 5.5a10.5 10.5 0 1 1-9.1 5.25"
        stroke="rgb(var(--accent))"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {dots.map((d) => (
        <circle key={d.i} cx={d.x} cy={d.y} r={d.i % 3 === 0 ? 1.7 : 1.05} fill={d.i % 3 === 0 ? "rgb(var(--accent-strong))" : "rgb(var(--accent))"} />
      ))}
      <rect x="13.4" y="13.4" width="5.2" height="5.2" rx="1.2" fill="rgb(var(--accent-2))" />
    </svg>
  );
}

export function LoopWordmark({ sub = true }: { sub?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LoopMark size={30} />
      <span className="leading-tight">
        <span className="block font-display text-xl tracking-tight text-ink">Loop</span>
        {sub && <span className="block text-2xs text-faint">post-quantum data market</span>}
      </span>
    </span>
  );
}
