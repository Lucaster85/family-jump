import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Zonas, reglas de aforo y configuración de salto (paso RS1 de la etapa 4), a 360 y 768 px.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const zone = `Área ${tag}`;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, "la página tiene scroll horizontal").toBe(false);
}

test("a 360 px carga una zona con una regla de aforo", async () => {
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.goto("/admin/reservas/zonas");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva zona" }));
  const sheet = admin.getByRole("dialog", { name: "Nueva zona" });
  await sheet.getByLabel("Nombre").fill(zone);
  await sheet.getByLabel("Capacidad").fill("60");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(admin.getByText("60 lugares · recambio 10 min · sin saltos")).toBeVisible();

  await tap(admin.getByRole("link", { name: zone }));
  await expect(
    admin.getByText(
      "Se usa la primera que coincide; si ninguna coincide, 60 lugares y 10 minutos de recambio.",
    ),
  ).toBeVisible();
  await tap(admin.getByRole("button", { name: "Nueva regla" }));
  const rule = admin.getByRole("dialog", { name: "Nueva regla de aforo" });
  await rule.getByLabel("Nombre").fill("Sábados a la tarde");
  await rule.getByLabel("Capacidad").fill("80");
  await rule.getByRole("button", { name: "Guardar" }).click();
  await expect(rule).toBeHidden();
  await expect(admin.getByText("80 lugares", { exact: true })).toBeVisible();
  await expectNoHorizontalScroll(admin);
});

test("a 768 px configura un salto con esa zona", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva categoría" }));
  await fillFields(admin, { Nombre: `Saltos ${tag}` });
  await admin
    .getByRole("dialog", { name: "Nueva categoría" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(admin.getByText(`Saltos ${tag}`, { exact: true })).toBeVisible();

  await admin.goto("/admin/catalogo/nuevo");
  await ready(admin);
  await tap(admin.getByRole("button", { name: /^Salto/ }));
  await fillFields(admin, { Nombre: `Salto ${tag}`, Precio: "10000" });
  await admin.getByLabel("Categoría").selectOption({ label: `Saltos ${tag}` });
  await admin.getByLabel("Unidad de negocio").selectOption({ label: "Salto" });
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/[0-9A-Z]{26}$/);

  await tap(admin.getByRole("tab", { name: "Salto" }));
  await expect(admin.getByText(/Falta configurar el salto/)).toBeVisible();
  await tap(admin.getByLabel("Zona"));
  await admin.getByRole("dialog", { name: "Zona" }).getByRole("button", { name: zone }).click();
  await admin.getByLabel("Horas").selectOption({ label: "2 horas" });
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin.getByText("Salto guardado")).toBeVisible();
  await expect(admin.getByText(/Falta configurar el salto/)).toBeHidden();
  await expectNoHorizontalScroll(admin);
  await admin.setViewportSize({ width: 360, height: 780 });
});
