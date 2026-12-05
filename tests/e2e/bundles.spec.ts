import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Combos (paso CA3 de la etapa 3): armar un combo con un grupo incluido y uno a elegir. El superadmin
// ingresa una vez.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const category = `Meriendas ${tag}`;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

async function newProduct(page: Page, kind: RegExp, name: string, price: string) {
  await page.goto("/admin/catalogo/nuevo");
  await ready(page);
  await tap(page.getByRole("button", { name: kind }));
  await fillFields(page, { Nombre: name, Precio: price });
  await page.getByLabel("Categoría").selectOption({ label: category });
  await page.getByLabel("Unidad de negocio").selectOption({ label: "Gastronomía" });
  await tap(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/catalogo\/[0-9A-Z]{26}$/);
}

async function pickProduct(page: Page, sheet: ReturnType<Page["getByRole"]>, name: string) {
  await sheet.getByRole("button", { name: /Producto/ }).click();
  const picker = page.getByRole("dialog", { name: "Producto" });
  await picker.getByRole("searchbox").fill(name);
  await picker.getByRole("button", { name, exact: true }).click();
}

test("arma un combo con un grupo incluido y uno a elegir", async () => {
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva categoría" }));
  await fillFields(admin, { Nombre: category });
  await admin
    .getByRole("dialog", { name: "Nueva categoría" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(admin.getByText(category, { exact: true })).toBeVisible();

  await newProduct(admin, /^Producto/, `Tostado ${tag}`, "2500");
  await newProduct(admin, /^Producto/, `Agua ${tag}`, "1000");
  await newProduct(admin, /^Producto/, `Gaseosa ${tag}`, "1500");
  await newProduct(admin, /^Combo/, `Merienda ${tag}`, "4000");
  await ready(admin);

  await tap(admin.getByRole("tab", { name: "Contenido" }));
  await expect(admin.getByText("Todavía no tiene contenido")).toBeVisible();

  // Algo incluido: el tostado.
  await tap(admin.getByRole("button", { name: "Agregar algo incluido" }));
  const included = admin.getByRole("dialog", { name: "Agregar algo incluido" });
  await pickProduct(admin, included, `Tostado ${tag}`);
  await included.getByRole("button", { name: "Guardar" }).click();
  await expect(included).toBeHidden();
  await expect(admin.getByText(`Incluye 1 Tostado ${tag}`)).toBeVisible();

  // Un grupo a elegir: la bebida, con agua por defecto y gaseosa con recargo.
  await tap(admin.getByRole("button", { name: "Agregar grupo" }));
  const groupSheet = admin.getByRole("dialog", { name: "Nuevo grupo" });
  await groupSheet.getByLabel("Nombre del grupo").fill("Bebida");
  await pickProduct(admin, groupSheet, `Agua ${tag}`);
  await groupSheet.getByRole("button", { name: "Guardar" }).click();
  await expect(groupSheet).toBeHidden();

  await tap(admin.getByRole("button", { name: "Agregar opción a Bebida" }));
  const optionSheet = admin.getByRole("dialog", { name: "Nueva opción" });
  await pickProduct(admin, optionSheet, `Gaseosa ${tag}`);
  await optionSheet.getByLabel("Recargo").fill("500");
  await optionSheet.getByRole("button", { name: "Guardar" }).click();
  await expect(optionSheet).toBeHidden();

  await expect(admin.getByText(`Incluye 1 Tostado ${tag} · Elegí 1 bebida entre 2`)).toBeVisible();
  await expect(admin.getByText(`1 Gaseosa ${tag} (+$ 500)`)).toBeVisible();

  // No se puede pedir elegir más de las opciones que hay.
  await tap(admin.getByRole("button", { name: "Editar el grupo Bebida" }));
  const editSheet = admin.getByRole("dialog", { name: "Editar grupo" });
  await editSheet.getByLabel("Elegir como mínimo").selectOption("3");
  await editSheet.getByLabel("Como máximo").selectOption("3");
  await editSheet.getByRole("button", { name: "Guardar" }).click();
  await expect(editSheet.getByRole("alert")).toContainText("no se pueden elegir 3");
  await admin.keyboard.press("Escape");

  const overflow = await admin.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
