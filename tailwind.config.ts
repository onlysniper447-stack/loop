import type { Config } from "tailwindcss";

// Design tokens live as CSS variables in src/app/globals.css; Tailwind maps to them.
// The `cyan` scale is intentionally re-pointed at Loop's muted "ice-teal" accent so
// any legacy cyan utility follows the brand instead of Tailwind's bright default.
const tok = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const accent = {
  50: "#eef8f6",
  100: "#d5eeea",
  200: "#b3dfd8",
  300: "#8fcbc2",
  400: "#6fb3a9",
  500: "#559990",
  600: "#447c75",
  700: "#38635e",
  800: "#2e4f4b",
  900: "#263f3d",
  950: "#142422",
};

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: tok("bg"),
        surface: "var(--surface)",
        "surface-2": tok("surface-2"),
        line: { DEFAULT: tok("line"), strong: tok("line-strong") },
        ink: tok("ink"),
        muted: tok("muted"),
        faint: tok("faint"),
        accent: { DEFAULT: tok("accent"), strong: tok("accent-strong"), 2: tok("accent-2") },
        cyan: accent,
        good: tok("good"),
        warn: tok("warn"),
        bad: tok("bad"),
      },
      fontFamily: {
        display: ["var(--font-display)", "ui-serif", "Georgia", "serif"],
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
        "display-sm": ["2.5rem", { lineHeight: "1.02", letterSpacing: "-0.02em" }],
        "display-md": ["3.75rem", { lineHeight: "0.98", letterSpacing: "-0.025em" }],
        "display-lg": ["5.25rem", { lineHeight: "0.94", letterSpacing: "-0.03em" }],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-lg)",
        "2xl": "var(--radius-xl)",
      },
      spacing: {
        section: "var(--space-section)",
        gutter: "var(--space-gutter)",
      },
      maxWidth: {
        shell: "72rem",
      },
    },
  },
  plugins: [],
} satisfies Config;
