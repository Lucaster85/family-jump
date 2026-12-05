import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Reglas de precio y mapa de la semana (paso CA4 de la etapa 3), y los horarios y días especiales con
// el campo de franja horaria único. El superadmin ingresa una vez.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const product = `Cumple ${tag}`;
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

const mapDay = (page: Page, day: string) =>
  page
    .getByRole("list", { name: "Precios de la semana" })
    .getByRole("listitem")
    .filter({ hasText: day });

async function newRule(page: Page, name: string, days: string[], price: string, holidays?: string) {
  await tap(page.getByRole("button", { name: "Nueva regla" }));
  const sheet = page.getByRole("dialog", { name: "Nueva regla" });
  await sheet.getByLabel("Nombre").fill(name);
  // Empieza en lunes a viernes: se apagan los que sobran y se prenden los que faltan.
  for (const day of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]) {
    const button = sheet.getByRole("button", { name: day, exact: true });
    const on = (await button.getAttribute("aria-pressed")) === "true";
    if (on !== days.includes(day)) await button.click();
  }
  if (holidays) await sheet.getByLabel("Feriados").selectOption({ label: holidays });
  await sheet.getByLabel("Precio").fill(price);
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
}

test("carga dos reglas y el mapa de la semana las muestra", async () => {
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva categoría" }));
  await fillFields(admin, { Nombre: `Eventos ${tag}` });
  await admin
    .getByRole("dialog", { name: "Nueva categoría" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(admin.getByText(`Eventos ${tag}`, { exact: true })).toBeVisible();

  await admin.goto("/admin/catalogo/nuevo");
  await ready(admin);
  await tap(admin.getByRole("button", { name: /^Producto/ }));
  await fillFields(admin, { Nombre: product, Precio: "20000" });
  await admin.getByLabel("Categoría").selectOption({ label: `Eventos ${tag}` });
  await admin.getByLabel("Unidad de negocio").selectOption({ label: "Eventos" });
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/[0-9A-Z]{26}$/);
  productUrl = new URL(admin.url()).pathname;

  await tap(admin.getByRole("tab", { name: "Precios" }));
  await expect(admin.getByText("Todavía no hay reglas")).toBeVisible();
  await newRule(admin, "Sábados y feriados", ["Sábado"], "28000", "También todos los feriados");
  await newRule(admin, "Viernes", ["Viernes"], "25000");

  await expect(mapDay(admin, "Sábado")).toContainText("$ 28.000");
  await expect(mapDay(admin, "Viernes")).toContainText("$ 25.000");
  await expect(mapDay(admin, "Domingo")).toContainText("$ 20.000");
  // Tocar un tramo dice de dónde sale el precio.
  await tap(mapDay(admin, "Sábado").getByRole("button").first());
  await expect(mapDay(admin, "Sábado").getByRole("status")).toContainText(
    "Regla «Sábados y feriados»",
  );
  await tap(mapDay(admin, "Domingo").getByRole("button").first());
  await expect(mapDay(admin, "Domingo").getByRole("status")).toContainText("Precio base");
  await expectNoHorizontalScroll(admin);

  await tap(admin.getByRole("tab", { name: "Historial" }));
  await expect(admin.getByText(/Viernes:\s*\$ 25\.000/)).toBeVisible();
});

test("en tamaño tablet reordena las reglas y el mapa se ve sin desbordes", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto(productUrl);
  await ready(admin);
  await tap(admin.getByRole("tab", { name: "Precios" }));
  const names = () =>
    admin
      .getByRole("region", { name: "Reglas de precio" })
      .getByRole("heading", { level: 3 })
      .allTextContents();
  expect(await names()).toEqual(["Sábados y feriados", "Viernes"]);
  await tap(admin.getByRole("button", { name: "Subir Viernes", exact: true }));
  await expect.poll(names).toEqual(["Viernes", "Sábados y feriados"]);
  await expect(mapDay(admin, "Sábado")).toContainText("$ 28.000");
  await expectNoHorizontalScroll(admin);
  await admin.setViewportSize({ width: 360, height: 780 });
});

test("los horarios y los días especiales siguen andando con el campo de franja horaria", async ({}, testInfo) => {
  await admin.goto("/admin/configuracion/horarios");
  await ready(admin);
  const sunday = admin.getByRole("button", { name: /Domingo/ });
  await tap(sunday);
  let sheet = admin.getByRole("dialog", { name: "Domingo" });
  await sheet.getByRole("button", { name: "Marcar cerrado" }).click();
  await expect(sheet).toBeHidden();
  await expect(sunday).toContainText("Cerrado");

  await tap(sunday);
  sheet = admin.getByRole("dialog", { name: "Domingo" });
  await sheet.getByRole("button", { name: "Agregar tramo" }).click();
  await sheet.getByLabel("Abre").fill("11:00");
  await sheet.getByLabel("Cierra").fill("19:00");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(sunday).toContainText("11:00 a 19:00");
  // Se deja como estaba.
  await tap(sunday);
  await admin
    .getByRole("dialog", { name: "Domingo" })
    .getByRole("button", { name: "Marcar cerrado" })
    .click();
  await expect(sunday).toContainText("Cerrado");

  await admin.goto("/admin/configuracion/feriados-y-dias-especiales");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Agregar día especial" }));
  const day = admin.getByRole("dialog", { name: "Día especial" });
  const date = testInfo.project.name === "mobile" ? "2031-03-10" : "2031-03-11";
  await day.getByLabel("Fecha").fill(date);
  await day.getByLabel("Abre").fill("10:00");
  await day.getByLabel("Cierra").fill("13:00");
  await day.getByRole("button", { name: "Guardar" }).click();
  await expect(day).toBeHidden();
  await expect(admin.getByText("Horario especial 10:00 a 13:00").first()).toBeVisible();
});
