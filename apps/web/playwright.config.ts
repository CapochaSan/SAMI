import { defineConfig, devices } from "@playwright/test";

/**
 * Configuración Playwright E2E para SAMI (apps/web).
 *
 * Antes de ejecutar en local:
 *  1. Asegurate de tener PostgreSQL + seed cargados y la API corriendo (`pnpm --filter @sami/api dev`).
 *  2. Levantá el frontend (`pnpm --filter @sami/web dev`) o configurá E2E_BASE_URL.
 *  3. Opcional: copiá `.env.e2e.example` a `.env.e2e` si usás credenciales distintas al seed local.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    timezoneId: "America/Argentina/Cordoba",
    locale: "es-AR",
    trace: "on-first-retry",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"] }
    }
  ]
  // Si preferís que Playwright levante Next.js automáticamente en local/CI:
  // webServer: {
  //   command: "pnpm dev",
  //   url: "http://localhost:3000",
  //   reuseExistingServer: !process.env.CI,
  //   timeout: 120_000
  // }
});
