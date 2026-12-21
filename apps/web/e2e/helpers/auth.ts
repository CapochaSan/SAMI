import { expect, Page } from "@playwright/test";

export type RolE2E = "ADMIN_PASTOR" | "LIDER_MINISTERIO" | "SERVIDOR";

interface CredencialesRol {
  email: string;
  password: string;
}

export function obtenerCredencialesRol(rol: RolE2E): CredencialesRol {
  switch (rol) {
    case "ADMIN_PASTOR":
      return {
        email: process.env.E2E_ADMIN_EMAIL || "admin@sami.local",
        password: process.env.E2E_ADMIN_PASSWORD || "AdminSami2026!"
      };
    case "LIDER_MINISTERIO":
      return {
        email: process.env.E2E_LIDER_EMAIL || "lider@sami.local",
        password: process.env.E2E_LIDER_PASSWORD || "LiderSami2026!"
      };
    case "SERVIDOR":
      return {
        email: process.env.E2E_SERVIDOR_EMAIL || "servidor@sami.local",
        password: process.env.E2E_SERVIDOR_PASSWORD || "ServidorSami2026!"
      };
  }
}

export async function cerrarBannerCookiesSiVisible(
  page: Page
): Promise<void> {
  const btnCookies = page.getByRole("button", { name: /^Entendido$/i });
  if (await btnCookies.isVisible().catch(() => false)) {
    await btnCookies.click({ force: true });
    await expect(btnCookies).toBeHidden({ timeout: 3_000 }).catch(() => {});
  }
}

export async function loginAs(page: Page, rol: RolE2E): Promise<void> {
  const { email, password } = obtenerCredencialesRol(rol);

  await page.goto("/login");
  await cerrarBannerCookiesSiVisible(page);
  await page.getByLabel(/Usuario o Correo/i).fill(email);
  await page.getByLabel(/Contraseña/i).fill(password);
  await page.locator('form button[type="submit"]').click();

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  await cerrarBannerCookiesSiVisible(page);
}

export async function esViewportMobile(page: Page): Promise<boolean> {
  const vp = page.viewportSize();
  return Boolean(vp && vp.width < 768);
}
