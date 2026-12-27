import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@sami/contracts": path.resolve(
        __dirname,
        "../../packages/contracts/src/index.ts"
      )
    }
  },
  test: {
    environment: "node",
    include: ["tests/**/*.spec.ts"]
  }
});
