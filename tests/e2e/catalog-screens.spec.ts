import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loginAsSuperadmin } from "../helpers/e2e-staff";

// Cierre de la etapa 3 (CA8): las pantallas nuevas del catálogo, en tamaño tablet (768 px), sin desborde
// horizontal. A 360 px están en el recorrido de todas las pantallas (staff-auth.spec.ts); las fichas de
// producto y de promoción se recorren a 360 y 768 px en las pruebas de cada paso.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let context: BrowserContext;
let admin: Page;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

const SCREENS = [
  "/admin/catalogo",
  "/admin/catalogo/nuevo",
  "/admin/catalogo/categorias",
  "/admin/catalogo/promociones",
  "/admin/catalogo/promociones/nueva",
  "/admin/catalogo/probar-precios",
];

test("las pantallas del catálogo se ven bien en tamaño tablet", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  for (const screen of SCREENS) {
    await admin.goto(screen);
    await admin.waitForLoadState("load");
    await admin.waitForTimeout(400);
    await expect(
      admin.getByText("This page could not be found."),
      `${screen} no existe`,
    ).toHaveCount(0);
    const overflow = await admin.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow, `${screen} tiene scroll horizontal`).toBe(false);
  }
});
