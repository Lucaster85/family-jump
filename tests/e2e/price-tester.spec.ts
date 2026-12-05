import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Motor de cálculo y "Probar precios" (paso CA6 de la etapa 3): el 2x1 dentro y fuera de horario. El
// superadmin ingresa una vez.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const oneHour = `1 hora ${tag}`;
const twoHours = `2 horas ${tag}`;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

/** El próximo miércoles (fecha "AAAA-MM-DD"). */
function nextWednesday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((3 - date.getUTCDay() + 7) % 7 || 7));
  return date.toISOString().slice(0, 10);
}

async function newProduct(page: Page, name: string, price: string, category: string) {
  await page.goto("/admin/catalogo/nuevo");
  await ready(page);
  await tap(page.getByRole("button", { name: /^Producto/ }));
  await fillFields(page, { Nombre: name, Precio: price });
  await page.getByLabel("Categoría").selectOption({ label: category });
  await page.getByLabel("Unidad de negocio").selectOption({ label: "Salto" });
  await tap(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/catalogo\/[0-9A-Z]{26}$/);
}

async function pick(page: Page, label: string, name: string) {
  await tap(page.getByRole("button", { name: new RegExp(label) }));
  const picker = page.getByRole("dialog", { name: label });
  await picker.getByRole("searchbox").fill(name);
  await picker.getByRole("button", { name, exact: true }).click();
}

test("prepara dos saltos y un 2x1 de lunes a viernes de 10 a 15", async () => {
  const category = `Saltos ${tag}`;
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva categoría" }));
  await fillFields(admin, { Nombre: category });
  await admin
    .getByRole("dialog", { name: "Nueva categoría" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(admin.getByText(category, { exact: true })).toBeVisible();
  await newProduct(admin, oneHour, "10000", category);
  await newProduct(admin, twoHours, "18000", category);

  await admin.goto("/admin/catalogo/promociones/nueva");
  await ready(admin);
  await fillFields(admin, { Nombre: `2x1 ${tag}` });
  await pick(admin, "Agregar un producto", oneHour);
  await pick(admin, "Agregar un producto", twoHours);
  await tap(admin.getByRole("button", { name: "Lunes a viernes" }));
  await tap(admin.getByRole("checkbox", { name: "Todo el día" }));
  await admin.getByLabel("Desde", { exact: true }).first().fill("10:00");
  await admin.getByLabel("Hasta", { exact: true }).first().fill("15:00");
  await tap(admin.getByRole("button", { name: "Guardar y activar" }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/promociones\/[0-9A-Z]{26}$/);
});

async function tryAt(page: Page, time: string) {
  await page.getByLabel("Para cuándo").fill(`${nextWednesday()}T${time}`);
  await tap(page.getByRole("button", { name: "Calcular" }));
  return page.getByRole("region", { name: "Resultado" });
}

test("en Probar precios el 2x1 vale dentro de horario y no fuera", async () => {
  await admin.goto("/admin/catalogo/probar-precios");
  await ready(admin);
  await pick(admin, "Agregar producto", twoHours);
  await admin.getByLabel("Cantidad").first().fill("2");
  await pick(admin, "Agregar producto", oneHour);

  let result = await tryAt(admin, "11:00");
  await expect(result).toContainText("Total $ 28.000");
  await expect(result).toContainText("Ahorro: $ 18.000");
  await expect(result).toContainText(`2x1 · 2x1 ${tag}`);

  result = await tryAt(admin, "17:00");
  await expect(result).toContainText("Total $ 46.000");
  await expect(result).toContainText("Ahorro: $ 0");
  const overflow = await admin.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});

test("en tamaño tablet: con canal Web da el error claro; en el local, el precio y su origen", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto("/admin/catalogo/probar-precios");
  await ready(admin);
  await pick(admin, "Agregar producto", oneHour);
  // Se cargó sin "Se vende en la web".
  await admin.getByLabel("Canal").selectOption("web");
  await admin.getByLabel("Para cuándo").fill(`${nextWednesday()}T11:00`);
  await tap(admin.getByRole("button", { name: "Calcular" }));
  await expect(admin.getByText(`«${oneHour}»: no se vende por la web.`)).toBeVisible();

  await admin.getByLabel("Canal").selectOption("pos");
  const result = await tryAt(admin, "11:00");
  await expect(result).toContainText("Precio $ 10.000 (precio base)");
  const overflow = await admin.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  await admin.setViewportSize({ width: 360, height: 780 });
});
