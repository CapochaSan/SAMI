import { expect, test } from "@playwright/test";
import { esViewportMobile, loginAs } from "./helpers/auth";

test.describe("Células y Auditoría del Sistema", () => {
  test("acceso a /celulas sin errores de consola ni respuestas 5xx", async ({
    page
  }) => {

    const erroresConsola: string[] = [];
    const errores5xx: string[] = [];
    
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const texto = msg.text();
      if (
        texto.includes("GSI_LOGGER") ||
        texto.includes("status of 403")
      ) {
      return;
      }
      erroresConsola.push(texto);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        errores5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/celulas");
    await page.waitForLoadState("networkidle");

    expect(errores5xx).toEqual([]);
    expect(erroresConsola).toEqual([]);
  });

  test("en /admin/auditoria los filtros Desde, Hasta y Módulo son accesibles y trazan eventos", async ({
    page
  }) => {
    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/admin/auditoria");

    const mobile = await esViewportMobile(page);
    if (mobile) {
      await page.getByRole("button", { name: /Abrir filtros|Filtros/i }).first().click();
      const dialog = page.getByRole("dialog", { name: /Filtrar auditoría/i });
      await expect(dialog).toBeVisible({ timeout: 10_000 });
      await expect(dialog.getByLabel("Desde")).toBeVisible();
      await expect(dialog.getByLabel("Hasta")).toBeVisible();

      const moduloSelect = dialog.getByLabel("Filtrar por módulo");
      await expect(moduloSelect).toBeVisible();
      await moduloSelect.selectOption("Persona");
      await expect(moduloSelect).toHaveValue("Persona");

      await moduloSelect.selectOption("Usuario");
      await expect(moduloSelect).toHaveValue("Usuario");
    } else {
      await expect(page.locator("#auditoria-desde")).toBeVisible({
        timeout: 10_000
      });
      await expect(page.locator("section").getByLabel("Hasta").first()).toBeVisible();

      const moduloSelect = page
        .locator("section")
        .getByLabel("Filtrar por módulo")
        .first();
      await expect(moduloSelect).toBeVisible();
      await moduloSelect.selectOption("Persona");
      await expect(moduloSelect).toHaveValue("Persona");

      await moduloSelect.selectOption("Usuario");
      await expect(moduloSelect).toHaveValue("Usuario");
    }
  });
});
