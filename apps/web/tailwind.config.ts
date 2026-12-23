import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/shared/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-plus-jakarta)",
          "Plus Jakarta Sans",
          "system-ui",
          "-apple-system",
          "sans-serif"
        ]
      },
      colors: {
        // Acento institucional único: Teal Petróleo profundo Río de Vida
        "brand-petrol": "#005A70",
        "brand-petrol-dark": "#004657",
        "brand-petrol-soft": "#E6F2F4",
        "brand-teal": "#0E7490",
        "brand-amber": "#B45309",
        // Superficies cálidas monocromáticas SAAC (Tema Claro)
        "saac-bg": "#F7F5F0",
        "saac-surface": "#FFFFFF",
        "saac-input": "#F2EFE9",
        "saac-border": "#E6E3DC",
        "saac-divider": "#EFECE6",
        "saac-ink": "#1C1B18",
        "saac-muted": "#6E6B63",
        "saac-subtle": "#78746C",
        // Superficies cálidas SAAC (Tema Oscuro)
        "saac-dark-bg": "#141514",
        "saac-dark-surface": "#1C1E1D",
        "saac-dark-input": "#242725",
        "saac-dark-border": "#2B2E2C",
        "saac-dark-ink": "#F3F2EE",
        "saac-dark-muted": "#9E9B93"
      },
      boxShadow: {
        saac: "0 1px 2px rgba(28, 27, 24, 0.03)"
      }
    }
  },
  plugins: []
};

export default config;
