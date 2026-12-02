"use client";

export type StepState = "pending" | "active" | "done" | "error" | "skipped";
export type Step = { label: string; state: StepState; note?: string };

/** Helper: build a steps array where everything before `index` is done and `index` has `state`. */
export function stepsAt(labels: string[], index: number, state: StepState = "active", notes: Record<number, string> = {}): Step[] {
  return labels.map((label, i) => ({
    label,
    state: i < index ? "done" : i === index ? state : "pending",
    note: notes[i],
  }));
}

export function Stepper({ steps, label }: { steps: Step[]; label: string }) {
  const active = steps.find((s) => s.state === "active" || s.state === "error");
  return (
    <div className="rounded-xl border border-line bg-bg/60 p-4">
      <p className="sr-only" role="status" aria-live="polite">
        {active ? `${label}: ${active.label}${active.state === "error" ? " failed" : ""}` : ""}
      </p>
      <ol className="space-y-2.5" aria-label={label}>
        {steps.map((s, i) => (
          <li key={s.label} className="flex items-start gap-3 text-sm">
            <span
              aria-hidden
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] ${
                s.state === "done"
                  ? "border-good/50 bg-good/15 text-good"
                  : s.state === "active"
                    ? "border-accent bg-accent/10 text-accent"
                    : s.state === "error"
                      ? "border-bad/60 bg-bad/15 text-bad"
                      : s.state === "skipped"
                        ? "border-line text-faint"
                        : "border-line text-faint"
              }`}
            >
              {s.state === "done" ? "✓" : s.state === "error" ? "!" : s.state === "active" ? <Spinner /> : s.state === "skipped" ? "–" : i + 1}
            </span>
            <span className="min-w-0">
              <span
                className={
                  s.state === "pending"
                    ? "text-faint"
                    : s.state === "error"
                      ? "text-bad"
                      : s.state === "active"
                        ? "text-ink"
                        : "text-muted"
                }
              >
                {s.label}
              </span>
              {s.note && <span className="block break-all font-mono text-2xs text-faint">{s.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Spinner() {
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3 animate-spin" aria-hidden>
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
