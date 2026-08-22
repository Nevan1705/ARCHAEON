import type { Config } from "tailwindcss";

/**
 * ARCHAEON design tokens.
 * Palette is authored in OKLCH: perceptually uniform, so equal lightness
 * steps actually read as equal steps. Neutrals carry a small warm chroma
 * (0.006-0.018) tinted toward the clay accent so nothing looks like dead grey.
 */
const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        /* neutrals - warm limestone paper */
        paper: {
          DEFAULT: "oklch(97.2% 0.009 82 / <alpha-value>)",
          raised: "oklch(99.3% 0.005 85 / <alpha-value>)",
          sunk: "oklch(94.4% 0.013 80 / <alpha-value>)",
          deep: "oklch(91.5% 0.016 78 / <alpha-value>)",
        },
        ink: {
          DEFAULT: "oklch(20% 0.018 50 / <alpha-value>)",
          soft: "oklch(38% 0.016 50 / <alpha-value>)",
          mute: "oklch(54% 0.014 55 / <alpha-value>)",
          faint: "oklch(70% 0.012 60 / <alpha-value>)",
        },
        rule: {
          DEFAULT: "oklch(88% 0.010 65 / <alpha-value>)",
          strong: "oklch(80% 0.014 65 / <alpha-value>)",
        },
        /* accent - excavated clay / burnt sienna */
        clay: {
          DEFAULT: "oklch(55% 0.155 42 / <alpha-value>)",
          deep: "oklch(44% 0.14 40 / <alpha-value>)",
          tint: "oklch(93.5% 0.035 58 / <alpha-value>)",
        },
        /* semantic - oxidised bronze, ochre, lapis, crimson */
        patina: {
          DEFAULT: "oklch(53% 0.085 178 / <alpha-value>)",
          deep: "oklch(42% 0.075 180 / <alpha-value>)",
          tint: "oklch(94% 0.028 178 / <alpha-value>)",
        },
        ochre: {
          DEFAULT: "oklch(66% 0.135 76 / <alpha-value>)",
          deep: "oklch(52% 0.12 72 / <alpha-value>)",
          tint: "oklch(95% 0.042 84 / <alpha-value>)",
        },
        lapis: {
          DEFAULT: "oklch(48% 0.125 258 / <alpha-value>)",
          tint: "oklch(94.5% 0.03 258 / <alpha-value>)",
        },
        crimson: {
          DEFAULT: "oklch(48% 0.17 20 / <alpha-value>)",
          tint: "oklch(94% 0.032 22 / <alpha-value>)",
        },
        /* the one intentional inversion: terminals */
        obsidian: {
          DEFAULT: "oklch(21% 0.014 58 / <alpha-value>)",
          raised: "oklch(27% 0.014 58 / <alpha-value>)",
          line: "oklch(34% 0.014 58 / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ["var(--font-display)"],
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
      fontSize: {
        /* 1.333 modular scale, 24px vertical rhythm */
        "2xs": ["0.6875rem", { lineHeight: "1rem", letterSpacing: "0.06em" }],
        xs: ["0.75rem", { lineHeight: "1.125rem" }],
        sm: ["0.875rem", { lineHeight: "1.5rem" }],
        base: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.3125rem", { lineHeight: "1.75rem", letterSpacing: "-0.01em" }],
        xl: ["1.75rem", { lineHeight: "2.125rem", letterSpacing: "-0.018em" }],
        "2xl": ["2.3125rem", { lineHeight: "2.5rem", letterSpacing: "-0.028em" }],
        "3xl": ["3.0625rem", { lineHeight: "3.25rem", letterSpacing: "-0.034em" }],
        "4xl": ["4.0625rem", { lineHeight: "4rem", letterSpacing: "-0.04em" }],
      },
      spacing: {
        /* 4pt base with the in-between steps 8pt systems make you fake */
        "1.5": "0.375rem",
        "4.5": "1.125rem",
        "18": "4.5rem",
        "22": "5.5rem",
      },
      borderRadius: {
        none: "0",
        xs: "3px",
        sm: "5px",
        DEFAULT: "7px",
        md: "9px",
        lg: "14px",
        xl: "20px",
      },
      boxShadow: {
        plate: "0 1px 1px oklch(20% 0.018 50 / 0.03), 0 4px 12px -6px oklch(20% 0.018 50 / 0.08)",
        lift: "0 2px 4px oklch(20% 0.018 50 / 0.04), 0 12px 28px -10px oklch(20% 0.018 50 / 0.14)",
        inset: "inset 0 1px 2px oklch(20% 0.018 50 / 0.06)",
        ring: "0 0 0 3px oklch(55% 0.155 42 / 0.18)",
      },
      transitionTimingFunction: {
        "out-quart": "cubic-bezier(0.25, 1, 0.5, 1)",
        "out-quint": "cubic-bezier(0.22, 1, 0.36, 1)",
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        "in-expo": "cubic-bezier(0.7, 0, 0.84, 0)",
        "in-out-quart": "cubic-bezier(0.65, 0, 0.35, 1)",
      },
      keyframes: {
        rise: {
          from: { opacity: "0", transform: "translate3d(0, 14px, 0)" },
          to: { opacity: "1", transform: "translate3d(0, 0, 0)" },
        },
        fade: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        strata: {
          from: { transform: "rotateX(58deg) rotateZ(0deg)" },
          to: { transform: "rotateX(58deg) rotateZ(360deg)" },
        },
        core: {
          from: { transform: "rotateX(-16deg) rotateY(0deg)" },
          to: { transform: "rotateX(-16deg) rotateY(360deg)" },
        },
        sweep: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(320%)" },
        },
        breathe: {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.35", transform: "scale(1.9)" },
        },
        drift: {
          "0%, 100%": { transform: "translate3d(0,0,0)" },
          "50%": { transform: "translate3d(0,-9px,0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        rise: "rise 0.62s cubic-bezier(0.16, 1, 0.3, 1) both",
        fade: "fade 0.4s cubic-bezier(0.16, 1, 0.3, 1) both",
        strata: "strata 26s linear infinite",
        core: "core 18s linear infinite",
        sweep: "sweep 2.1s cubic-bezier(0.65, 0, 0.35, 1) infinite",
        breathe: "breathe 2.6s cubic-bezier(0.65, 0, 0.35, 1) infinite",
        drift: "drift 7s cubic-bezier(0.65, 0, 0.35, 1) infinite",
        shimmer: "shimmer 1.8s linear infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
export default config;
