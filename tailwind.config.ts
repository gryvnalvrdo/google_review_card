import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans, 'Roboto')", "Roboto", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-sans, 'Roboto')", "Roboto", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        elevated: "var(--bg-elevated)",
        popover: "var(--bg-popover)",
        ink: "var(--text-ink)",
        subtle: "var(--text-subtle)",
        muted: "var(--text-muted)",
        hairline: "var(--border-hairline)",
        strong: "var(--border-strong)",
        accent: {
          DEFAULT: "#6366F1",
          hover: "#818CF8",
          soft: "rgba(99, 102, 241, 0.14)",
        },
      },
      borderColor: {
        hairline: "var(--border-hairline)",
        strong: "var(--border-strong)",
      },
      boxShadow: {
        card: "inset 0 1px 0 rgba(255, 255, 255, 0.045), 0 1px 2px rgba(0, 0, 0, 0.35)",
        popover: "0 18px 48px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06)",
        dock: "0 -10px 32px rgba(0, 0, 0, 0.5)",
      },
    },
  },
  plugins: [],
};

export default config;
