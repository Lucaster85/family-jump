import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Promociones (paso CA5 de la etapa 3): cargar un 2x1 y verlo "Activa" o "Programada". El superadmin
// ingresa una vez.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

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

async function addProduct(page: Page, name: string) {
  await tap(page.getByRole("button", { name: /Agregar un producto/ }));
  const picker = page.getByRole("dialog", { name: "Agregar un producto" });
  await picker.getByRole("searchbox").fill(name);
  await picker.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("list", { name: "Productos de la promoción" })).toContainText(name);
}

test("carga un 2x1 de lunes a viernes de 10 a 15 y lo ve activo o programado", async () => {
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
  await newProduct(admin, `1 hora ${tag}`, "10000", category);
  await newProduct(admin, `2 horas ${tag}`, "18000", category);

  await admin.goto("/admin/catalogo/promociones/nueva");
  await ready(admin);
  await fillFields(admin, { Nombre: `2x1 ${tag}` });
  // "Lleva N, paga M" viene elegido, con 2 y 1.
  await expect(admin.getByText("Se ve como:")).toContainText("2x1");
  await addProduct(admin, `1 hora ${tag}`);
  await addProduct(admin, `2 horas ${tag}`);
  await tap(admin.getByRole("button", { name: "Lunes a viernes" }));
  await tap(admin.getByRole("checkbox", { name: "Todo el día" }));
  await admin.getByLabel("Desde", { exact: true }).first().fill("10:00");
  await admin.getByLabel("Hasta", { exact: true }).first().fill("15:00");

  // Un 3x5 no se guarda.
  await admin.getByLabel("Lleva", { exact: true }).fill("3");
  await admin.getByLabel("Paga", { exact: true }).fill("5");
  await tap(admin.getByRole("button", { name: "Guardar y activar" }));
  await expect(admin.getByText(/3x5 no existe/)).toBeVisible();
  await admin.getByLabel("Lleva", { exact: true }).fill("2");
  await admin.getByLabel("Paga", { exact: true }).fill("1");

  await tap(admin.getByRole("button", { name: "Guardar y activar" }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/promociones\/[0-9A-Z]{26}$/);
  await expect(admin.getByText(/^(Activa|Programada)$/)).toBeVisible();

  // Pausar y activar.
  await tap(admin.getByRole("button", { name: "Pausar" }));
  await expect(admin.getByText("Pausada", { exact: true })).toBeVisible();
  await tap(admin.getByRole("button", { name: "Activar" }));
  await expect(admin.getByText(/^(Activa|Programada)$/)).toBeVisible();

  await admin.goto("/admin/catalogo/promociones");
  await ready(admin);
  const card = admin.getByRole("link", { name: new RegExp(`2x1 ${tag}`) });
  await expect(card).toContainText("Vale lunes a viernes · de 10 a 15");
  await expect(card).toContainText(/Activa|Programada/);
  const overflow = await admin.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
