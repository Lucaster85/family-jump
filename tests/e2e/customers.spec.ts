import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Recepción carga una familia, la busca y abre su ficha (paso C1 de la etapa 2). El superadmin
// ingresa una vez y comparte la sesión: el ingreso tiene límite de intentos.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let context: BrowserContext;
let admin: Page;
const dni = String(30_000_000 + (Number(unique().slice(-6)) % 9_000_000));
const lastName = `Prueba${unique()}`;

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

test("carga una familia con un chico en un solo formulario", async () => {
  await admin.goto("/admin/clientes/nuevo");
  await ready(admin);
  await fillFields(admin, {
    Nombre: "Ana",
    Apellido: lastName,
    Documento: `${dni.slice(0, 2)}.${dni.slice(2, 5)}.${dni.slice(5)}`,
    Teléfono: "11 2345 6789",
  });
  await tap(admin.getByRole("button", { name: "Agregar un chico" }));
  const kid = admin.getByRole("listitem").or(admin.locator("form")).last();
  await kid.getByLabel("Nombre").last().fill("Valentina");
  await kid.getByLabel("Fecha de nacimiento").last().fill("2019-12-02");
  await expectNoHorizontalScroll(admin);
  await tap(admin.getByRole("button", { name: "Guardar" }));
  await expect(admin).toHaveURL(/\/admin\/clientes\/[0-9A-Z]{26}$/);
  await expect(admin.getByRole("heading", { name: `Ana ${lastName}` })).toBeVisible();
  await expect(admin.getByText(`Valentina ${lastName}`)).toBeVisible();
  await expect(admin.getByText(/\d+ años · Hijo o hija/)).toBeVisible();
  await expectNoHorizontalScroll(admin);
});

test("la encuentra por documento sin puntos y por el nombre del chico", async () => {
  await admin.goto(`/admin/clientes?buscar=${dni}`);
  await ready(admin);
  await expect(admin.getByRole("link", { name: new RegExp(`Ana ${lastName}`) })).toBeVisible();

  await admin.goto(`/admin/clientes?buscar=${encodeURIComponent(`Valen ${lastName}`)}`);
  await ready(admin);
  await tap(admin.getByRole("link", { name: new RegExp(`Ana ${lastName}`) }));
  await expect(admin.getByRole("heading", { name: `Ana ${lastName}` })).toBeVisible();
});

test("en tamaño tablet la ficha se ve sin desbordes y agrega un chico", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto(`/admin/clientes?buscar=${dni}`);
  await ready(admin);
  await tap(admin.getByRole("link", { name: new RegExp(`Ana ${lastName}`) }));
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Agregar un chico" }));
  const sheet = admin.getByRole("dialog", { name: "Agregar un chico" });
  await sheet.getByLabel("Nombre").fill("Tomás");
  await sheet.getByLabel("Fecha de nacimiento").fill("2021-03-10");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByText(`Tomás ${lastName}`)).toBeVisible();
  await expectNoHorizontalScroll(admin);
});

test("carga datos para factura A en la ficha y rechaza un CUIT mal escrito", async () => {
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.goto(`/admin/clientes?buscar=${dni}`);
  await ready(admin);
  await tap(admin.getByRole("link", { name: new RegExp(`Ana ${lastName}`) }));
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Agregar datos para factura A" }));
  const sheet = admin.getByRole("dialog", { name: "Datos para facturar" });
  await sheet.getByLabel("CUIT").fill("20-12345678-0");
  await sheet.getByLabel("Razón social").fill("Pérez SRL");
  await sheet.getByLabel("Domicilio fiscal").fill("Av. Siempreviva 742");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet.getByText("El CUIT no es válido")).toBeVisible();
  await sheet.getByLabel("CUIT").fill("20-12345678-6");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByText("CUIT 20-12345678-6 · Responsable Inscripto")).toBeVisible();
  await expect(admin.getByText("Por defecto")).toBeVisible();
  await expectNoHorizontalScroll(admin);
});
