import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Productos y variantes (paso CA2 de la etapa 3): cargar unas medias con talles, cambiar el precio de
// un talle y el del producto, y verlo en el historial y en la lista. El superadmin ingresa una vez.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const store = `Tienda ${tag}`;
const product = `Medias ${tag}`;
let productUrl = "";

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

test("carga unas medias con talles S, M y L, en la web y en el local", async () => {
  // La categoría, con su unidad por defecto.
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva categoría" }));
  const sheet = admin.getByRole("dialog", { name: "Nueva categoría" });
  await fillFields(admin, { Nombre: store });
  await sheet.getByLabel("Unidad de negocio").selectOption({ label: "Tienda" });
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();

  await admin.goto("/admin/catalogo/nuevo");
  await ready(admin);
  // Primero el tipo, en tarjetas grandes.
  await tap(admin.getByRole("button", { name: /^Producto/ }));
  await fillFields(admin, { Nombre: product, Precio: "3500" });
  await admin.getByLabel("Categoría").selectOption({ label: store });
  // La unidad se completó con la de la categoría.
  await expect(admin.getByLabel("Unidad de negocio")).not.toHaveValue("");
  await tap(admin.getByRole("switch", { name: "Se vende en la web" }));
  for (const [index, size] of ["S", "M", "L"].entries()) {
    await tap(admin.getByRole("button", { name: "Agregar variante" }));
    await admin.getByLabel(`Nombre de la variante ${index + 1}`).fill(size);
  }
  await expectNoHorizontalScroll(admin);
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/[0-9A-Z]{26}$/);
  productUrl = new URL(admin.url()).pathname;
  await expect(admin.getByRole("heading", { name: product, level: 1 })).toBeVisible();

  await tap(admin.getByRole("tab", { name: "Variantes" }));
  for (const size of ["S", "M", "L"])
    await expect(admin.getByRole("heading", { name: size, exact: true })).toBeVisible();
  await tap(admin.getByRole("tab", { name: "Historial" }));
  await expect(admin.getByText(/Precio base:\s*\$ 3\.500/)).toBeVisible();
  await expectNoHorizontalScroll(admin);
});

test("el talle M a $4.000 queda en el historial y la lista muestra «Desde»", async () => {
  await admin.goto(productUrl);
  await ready(admin);
  await tap(admin.getByRole("tab", { name: "Variantes" }));
  await tap(admin.getByRole("button", { name: "Editar M", exact: true }));
  const sheet = admin.getByRole("dialog", { name: "Editar variante" });
  await sheet.getByLabel("Precio").fill("4000");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(admin.getByText("$ 4.000")).toBeVisible();

  await tap(admin.getByRole("tab", { name: "Historial" }));
  await expect(admin.getByText(/M:\s*\$ 4\.000/)).toBeVisible();

  await admin.goto("/admin/catalogo");
  await ready(admin);
  const card = admin.getByRole("link", { name: new RegExp(product) });
  await expect(card).toContainText("Desde $ 3.500");
  await expect(card).toContainText("Web");
  await expect(card).toContainText("Local");
  // El buscador lo encuentra sin acentos ni mayúsculas.
  await admin.getByRole("searchbox").fill(product.toUpperCase());
  await expect(card).toBeVisible();
  await expectNoHorizontalScroll(admin);
});

test("en tamaño tablet cambia el precio del producto y lo archiva y restaura", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto(productUrl);
  await ready(admin);
  await fillFields(admin, { Precio: "3800" });
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin.getByText("Datos guardados")).toBeVisible();
  await tap(admin.getByRole("tab", { name: "Historial" }));
  await expect(admin.getByText(/Precio base:\s*\$ 3\.800/)).toBeVisible();
  await expectNoHorizontalScroll(admin);

  await tap(admin.getByRole("tab", { name: "Datos" }));
  await tap(admin.getByRole("button", { name: "Archivar", exact: true }));
  await admin
    .getByRole("dialog", { name: "Archivar el producto" })
    .getByRole("button", { name: "Archivar" })
    .click();
  await expect(admin.getByRole("button", { name: "Restaurar" })).toBeVisible();
  await tap(admin.getByRole("button", { name: "Restaurar" }));
  await expect(admin.getByRole("button", { name: "Archivar", exact: true })).toBeVisible();
  await admin.setViewportSize({ width: 360, height: 780 });
});
