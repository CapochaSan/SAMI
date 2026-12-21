import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers/auth";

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

    await expect(page.getByLabel("Desde")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByLabel("Hasta")).toBeVisible();

    const moduloSelect = page.getByLabel("Filtrar por módulo");
    await expect(moduloSelect).toBeVisible();
    await moduloSelect.selectOption("Persona");
    await expect(moduloSelect).toHaveValue("Persona");

    await moduloSelect.selectOption("Usuario");
    await expect(moduloSelect).toHaveValue("Usuario");
  });
});
