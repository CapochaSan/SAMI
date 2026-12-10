import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        "brand-petrol": "#005A70",
        "brand-petrol-dark": "#004657",
        "brand-teal": "#33A1A6",
        "brand-amber": "#F28C1B"
      }
    }
  },
  plugins: []
};

export default config;
