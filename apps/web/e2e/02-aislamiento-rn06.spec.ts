import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers/auth";

test.describe("Aislamiento estricto RN-06 (Consejería y Disciplina)", () => {
  test("SERVIDOR no puede ver contenido confidencial al navegar a /consejeria", async ({
    page
  }) => {
    await loginAs(page, "SERVIDOR");
    await page.goto("/consejeria");

    await expect(
      page.getByText(/Tu usuario no tiene permisos para realizar esta acción|Acceso restringido/i)
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Nueva Nota Confidencial/i)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Abrir acciones rápidas/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /^\+?Nuevo$/i })
    ).toHaveCount(0);
  });

  test("ADMIN_PASTOR en /consejeria no persiste datos RN-06 en storage ni Service Worker caches", async ({
    page
  }) => {
    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/consejeria");

    await expect(
      page.getByText(/Cifrado RN-06/i).first()
    ).toBeVisible({ timeout: 10_000 });

    const almacenamiento = await page.evaluate(async () => {
      const localKeys = Object.keys(window.localStorage);
      const localDump = localKeys
        .map((k) => `${k}:${window.localStorage.getItem(k) ?? ""}`)
        .join("\n")
        .toLowerCase();

      const sessionKeys = Object.keys(window.sessionStorage);
      const sessionDump = sessionKeys
        .map((k) => `${k}:${window.sessionStorage.getItem(k) ?? ""}`)
        .join("\n")
        .toLowerCase();

      let cacheUrls: string[] = [];
      if ("caches" in window) {
        const names = await window.caches.keys();
        for (const name of names) {
          const cache = await window.caches.open(name);
          const reqs = await cache.keys();
          cacheUrls = cacheUrls.concat(reqs.map((r) => r.url.toLowerCase()));
        }
      }

      return { localDump, sessionDump, cacheUrls };
    });

    expect(almacenamiento.localDump).not.toContain("notas-confidenciales");
    expect(almacenamiento.localDump).not.toContain("procesos-pastorales");
    expect(almacenamiento.sessionDump).not.toContain("notas-confidenciales");
    expect(almacenamiento.sessionDump).not.toContain("procesos-pastorales");

    for (const url of almacenamiento.cacheUrls) {
      expect(url).not.toContain("notas-confidenciales");
      expect(url).not.toContain("procesos-pastorales");
      expect(url).not.toContain("/disciplina");
    }
  });

  test("/admin/auditoria no expone contenido de Consejería Confidencial ni Disciplina", async ({
    page
  }) => {
    await loginAs(page, "ADMIN_PASTOR");
    await page.goto("/admin/auditoria");

    const vp = page.viewportSize();
    if (vp && vp.width < 768) {
      await expect(
        page.getByRole("tablist", { name: /Secciones de Auditoría del Sistema/i })
      ).toBeVisible({ timeout: 10_000 });
    } else {
      await expect(
        page.getByRole("heading", { name: /Auditoría del Sistema/i })
      ).toBeVisible({ timeout: 10_000 });
    }

    const bodyText = (await page.locator("main").innerText()).toLowerCase();
    expect(bodyText).not.toContain("notapastoralconfidencial");
    expect(bodyText).not.toContain("disciplina pastoral");
  });
});
