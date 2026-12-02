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

test("une dos fichas de la misma persona y queda una sola", async () => {
  await admin.setViewportSize({ width: 360, height: 780 });
  const dupName = `Duplicada${unique()}`;
  // Una segunda ficha de la misma persona, cargada con otro dato.
  await admin.goto("/admin/clientes/nuevo");
  await ready(admin);
  await fillFields(admin, { Nombre: "Ana", Apellido: dupName, Teléfono: "11 9876 5432" });
  await tap(admin.getByRole("button", { name: "Guardar" }));
  await expect(admin).toHaveURL(/\/admin\/clientes\/[0-9A-Z]{26}$/);

  await admin.goto(`/admin/clientes?buscar=${dni}`);
  await ready(admin);
  await tap(admin.getByRole("link", { name: new RegExp(`Ana ${lastName}`) }));
  await ready(admin);
  const keptUrl = admin.url();
  await tap(admin.getByRole("button", { name: "Unir con otra ficha" }));
  const sheet = admin.getByRole("dialog", { name: "Unir con otra ficha" });
  await sheet.getByRole("button", { name: /La otra ficha/ }).click();
  const picker = admin.getByRole("dialog", { name: "La otra ficha" });
  await picker.getByRole("searchbox").fill(dupName);
  await picker.getByRole("button", { name: new RegExp(`Ana ${dupName}`) }).click();
  await expect(sheet.getByText("¿Cuál queda?")).toBeVisible();
  await sheet.getByRole("radio").first().check();
  const keptIsFirst = (
    await sheet.getByRole("radio").first().locator("..").textContent()
  )?.includes(lastName);
  if (!keptIsFirst) await sheet.getByRole("radio").nth(1).check();
  await sheet.getByRole("button", { name: "Unir", exact: true }).click();
  await admin
    .getByRole("dialog", { name: "Unir las fichas" })
    .getByRole("button", { name: "Unir" })
    .click();
  await expect(admin).toHaveURL(keptUrl);
  await expect(admin.getByText("Fichas unidas")).toBeVisible();
  // Queda la ficha elegida, con su propio teléfono (el de la otra solo completa lo que faltaba).
  await expect(admin.getByRole("heading", { name: `Ana ${lastName}` })).toBeVisible();

  await admin.goto(`/admin/clientes?buscar=${encodeURIComponent(dupName)}`);
  await ready(admin);
  await expect(admin.getByText("No encontramos a nadie")).toBeVisible();
});
