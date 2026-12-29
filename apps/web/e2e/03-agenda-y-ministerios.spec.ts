import { expect, test } from "@playwright/test";
import { esViewportMobile, loginAs } from "./helpers/auth";

test.describe("Agenda y Ministerios UX", () => {
  test("en /agenda el calendario aparece primero y el filtro estricto funciona", async ({
    page
  }) => {
    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/agenda");

    if (await esViewportMobile(page)) {
      await expect(
        page.getByRole("tablist", { name: /Secciones de agenda/i })
      ).toBeVisible({ timeout: 10_000 });
    } else {
      await expect(
        page.getByRole("heading", { name: /Agenda General y Cronogramas/i })
      ).toBeVisible({ timeout: 10_000 });
    }

    const filtroBtn = page.getByRole("button", { name: /Todo/i }).first();
    if (await filtroBtn.isVisible().catch(() => false)) {
      await filtroBtn.click();
      const dialog = page.getByRole("dialog", {
        name: /Filtrar vista del calendario/i
      });
      await expect(dialog).toBeVisible();

      await dialog.getByRole("button", { name: /Limpiar/i }).click();
      await expect(
        page.getByRole("button", { name: /Ninguno seleccionado/i })
      ).toBeVisible();

      await dialog.getByRole("button", { name: /Solo Iglesia/i }).click();
      await expect(
        page.getByRole("button", { name: /Solo Iglesia/i }).first()
      ).toBeVisible();

      // Destildar un ministerio puntual no oculta eventos públicos/generales (ej. Escuela Bíblica)
      await dialog.getByRole("button", { name: /Todas/i }).click();
      const checkboxes = dialog.locator('input[type="checkbox"]');
      const totalChecks = await checkboxes.count();
      if (totalChecks > 1) {
        const primerMinisterioCheck = checkboxes.nth(1);
        if (await primerMinisterioCheck.isChecked()) {
          await primerMinisterioCheck.uncheck();
        }
        await expect(
          page.getByRole("button", { name: /Ninguno seleccionado/i })
        ).toHaveCount(0);
      }
    }
  });

  test("en /ministerios al seleccionar una tarjeta aparece la barra de acciones sobre el BottomTabBar", async ({
    page
  }) => {
    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/ministerios");

    const primeraTarjeta = page.locator("section article[role='button']").first();
    const hayTarjetas = await primeraTarjeta.isVisible().catch(() => false);
    if (!hayTarjetas) {
      test.skip();
      return;
    }

    await primeraTarjeta.click();

    const abrirPortalLink = page.getByRole("link", {
      name: /Abrir portal/i
    });
    await expect(abrirPortalLink).toBeVisible();

    if (await esViewportMobile(page)) {
      const barBox = await abrirPortalLink.boundingBox();
      const bottomNav = page.locator("nav").last();
      const navBox = await bottomNav.boundingBox();
      if (barBox && navBox) {
        expect(barBox.y + barBox.height).toBeLessThanOrEqual(navBox.y + 4);
      }
    }
  });

  test("en /biblioteca el portal unificado carga sin errores 5xx ni fallos de consola", async ({
    page
  }) => {
    const erroresConsola: string[] = [];
    const errores5xx: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const texto = msg.text();
      if (texto.includes("GSI_LOGGER")) return;
      erroresConsola.push(texto);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        errores5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/biblioteca");
    await page.waitForLoadState("networkidle");

    expect(errores5xx).toEqual([]);
    expect(erroresConsola).toEqual([]);
  });
});
