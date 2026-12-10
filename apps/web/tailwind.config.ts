import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        "brand-petrol": "#005A70",
        "brand-petrol-dark": "#004657",
        "brand-teal": "#33A1A6",
        "brand-amber": "#F28C1B",
        "ivory-bg": "#F9F7F3",
        "ivory-border": "#E7E5E0",
        "ink-primary": "#18181B",
        "ink-secondary": "#57534E",
        "charcoal-bg": "#141615",
        "charcoal-surface": "#1E2120",
        "charcoal-border": "#2E3331",
        "charcoal-ink": "#F4F4F5"
      }
    }
  },
  plugins: []
};

export default config;
