import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: "#092645",
        "deep-blue": "#153B60",
        orange: "#F58220",
        "orange-soft": "#FFF2E6",
        "soft-white": "#F5F7FA",
        slate: "#64748B",
        border: "#E2E8F0",
        primary: {
          DEFAULT: "#092645",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#153B60",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#FFF2E6",
          foreground: "#092645",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        heading: ["var(--font-heading)", "var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        hindi: ["var(--font-devanagari)", "var(--font-sans)", "sans-serif"],
      },
      borderRadius: {
        sm: "6px",
        md: "8px",
        lg: "10px",
        xl: "12px",
      },
    },
  },
  plugins: [],
};

export default config;
