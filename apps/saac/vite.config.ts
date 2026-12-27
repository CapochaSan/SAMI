import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@sami/contracts": path.resolve(
        __dirname,
        "../../packages/contracts/src/index.ts"
      )
    }
  },
  server: {
    port: 3002,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true
      }
    }
  },
  preview: {
    port: 3002
  }
});
