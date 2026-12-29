import { expect, test } from "@playwright/test";
import { esViewportMobile, loginAs } from "./helpers/auth";

test.describe("Autenticación y visibilidad por rol", () => {
  test("redirige a /login al intentar acceder a rutas protegidas sin sesión", async ({
    page
  }) => {
    for (const ruta of ["/dashboard", "/consejeria", "/admin/auditoria"]) {
      await page.goto(ruta);
      await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
    }
  });

  test("ADMIN_PASTOR accede a /dashboard y ve Auditoría y Consejería", async ({
    page
  }) => {
    await loginAs(page, "ADMIN_PASTOR");
    const mobile = await esViewportMobile(page);

    if (!mobile) {
      const auditoriaLink = page.getByRole("link", { name: /Auditoría/i }).first();
      await auditoriaLink.scrollIntoViewIfNeeded();
      await expect(auditoriaLink).toBeVisible();

      const consejeriaLink = page.getByRole("link", { name: /Consejería/i }).first();
      await consejeriaLink.scrollIntoViewIfNeeded();
      await expect(consejeriaLink).toBeVisible();
    } else {
      await expect(page.getByRole("navigation").last()).toBeVisible();
    }
  });

  test("LIDER_MINISTERIO inicia sesión y no ve Auditoría ni Consejería", async ({
    page
  }) => {
    await loginAs(page, "LIDER_MINISTERIO");

    await expect(page.getByRole("link", { name: /Auditoría/i })).toHaveCount(
      0
    );
    await expect(page.getByRole("link", { name: /Consejería/i })).toHaveCount(
      0
    );
  });

  test("SERVIDOR inicia sesión y no ve Auditoría ni Consejería", async ({
    page
  }) => {
    await loginAs(page, "SERVIDOR");

    await expect(page.getByRole("link", { name: /Auditoría/i })).toHaveCount(
      0
    );
    await expect(page.getByRole("link", { name: /Consejería/i })).toHaveCount(
      0
    );
    await expect(page.getByRole("link", { name: /Usuarios/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Reportes/i })).toHaveCount(0);
  });

  test("permisos granulares: LIDER_MINISTERIO respeta alcance sin acceso a Usuarios ni edición global no autorizada", async ({
    page
  }) => {
    await loginAs(page, "LIDER_MINISTERIO");
    await expect(page.getByRole("link", { name: /Usuarios/i })).toHaveCount(0);

    await page.goto("/personas");
    if (await esViewportMobile(page)) {
      await expect(
        page.getByLabel(/Buscar persona por nombre, apellido o teléfono/i).first()
      ).toBeVisible({ timeout: 10_000 });
    } else {
      await expect(
        page.getByRole("heading", { name: /Personas|Directorio/i }).first()
      ).toBeVisible({ timeout: 10_000 });
    }
  });
});
