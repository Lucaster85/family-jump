import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { latestEmailCode } from "../helpers/e2e-db";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Vincular una cuenta web con una ficha que ya existía (paso C9 de la etapa 2): la ficha no tiene
// email, así que el pedido se aprueba en recepción, con el PIN de quien aprueba, en un puesto.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let adminContext: BrowserContext;
let admin: Page;
const staffSurname = `Vinculo${unique()}`;
const kidName = `Benicio${unique().slice(-4)}`;
const dni = String(32_000_000 + (Number(unique().slice(-6)) % 900_000));

test.beforeAll(async ({ browser }, testInfo) => {
  adminContext = await browser.newContext(testInfo.project.use);
  admin = await adminContext.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await adminContext.close();
});

async function pickLookup(page: Page, label: RegExp, option: string) {
  await page.getByRole("button", { name: label }).click();
  await page.getByRole("button", { name: option, exact: true }).click();
}

test("una cuenta nueva con un documento existente se vincula en recepción con PIN", async ({
  browser,
  page,
}, testInfo) => {
  // 1. La ficha vieja: sin email, con un chico.
  await admin.goto("/admin/clientes/nuevo");
  await ready(admin);
  await fillFields(admin, {
    Nombre: "Marta",
    Apellido: "Gómez",
    Documento: dni,
    Teléfono: "11 3333 4444",
  });
  await tap(admin.getByRole("button", { name: "Agregar un chico" }));
  await admin.locator("form").getByLabel("Nombre").last().fill(kidName);
  await admin.locator("form").getByLabel("Fecha de nacimiento").last().fill("2017-05-05");
  await tap(admin.getByRole("button", { name: "Guardar" }));
  await expect(admin).toHaveURL(/\/admin\/clientes\/[0-9A-Z]{26}$/);
  const fichaUrl = admin.url();

  // 2. La persona se crea una cuenta y completa sus datos con ese documento.
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.40.${Date.now() % 250}.9` });
  const email = `vinculo-${Date.now()}@ejemplo.com`;
  await page.goto("/crear-cuenta");
  await ready(page);
  await fillFields(page, {
    Nombre: "Marta Gómez",
    Email: email,
    Contraseña: "una-clave-larga-123",
  });
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/verificar-email/);
  await ready(page);
  await fillFields(page, { Código: await latestEmailCode(email) });
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/cuenta\/completar/);
  await ready(page);
  await fillFields(page, { Documento: dni, Teléfono: "11 3333 4444" });
  const accept = page.getByRole("checkbox", { name: /^Acepto/ });
  if (await accept.isVisible()) await accept.click();
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  // Siempre la misma pantalla: no dice si encontró datos.
  await expect(page).toHaveURL(/\/cuenta\/vincular/);
  await expect(page.getByText(/te mandamos un código al email que figura en ellos/)).toBeVisible();
  await page.getByRole("link", { name: "Seguir a mi cuenta" }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByText(kidName)).toHaveCount(0);

  // 3. Una persona de recepción con PIN y este navegador como puesto.
  await admin.goto("/admin/personal");
  await ready(admin);
  await admin.getByRole("button", { name: "Agregar persona" }).click();
  await fillFields(admin, { Nombre: "Rocío", Apellido: staffSurname });
  await pickLookup(admin, /^Rol/, "Recepción");
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(admin).toHaveURL(/\/admin\/personal\/[0-9A-Z]{26}/);
  await ready(admin);
  await fillFields(admin, { "PIN nuevo (de 4 a 6 números)": "3719" });
  await tap(admin.getByRole("button", { name: "Fijar o reiniciar PIN" }));
  await expect(admin.getByText("PIN guardado")).toBeVisible();
  await admin.goto("/admin/dispositivos");
  await ready(admin);
  await admin.getByRole("button", { name: "Enrolar este dispositivo" }).click();
  await fillFields(admin, { "Nombre del puesto": `Recepción ${staffSurname}` });
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Enrolar", exact: true }).click();
  await expect(admin.getByText("Este dispositivo quedó enrolado como puesto")).toBeVisible();

  const station = await browser.newContext({
    ...testInfo.project.use,
    viewport: { width: 768, height: 1024 },
  });
  await station.addCookies((await adminContext.cookies()).filter((c) => c.name === "fj_device"));
  const desk = await station.newPage();
  await desk.goto("/admin/operador");
  await ready(desk);
  await desk.getByRole("button", { name: `Rocío ${staffSurname}` }).click();
  for (const digit of "3719") await desk.getByRole("button", { name: digit, exact: true }).click();
  await desk.getByRole("button", { name: "Ingresar" }).click();
  await expect(desk.getByRole("button", { name: "Cambiar de operador" })).toBeVisible();

  // 4. Recepción encuentra el pedido y lo aprueba con su PIN.
  await desk.goto("/admin/clientes?vinculo=pendiente");
  await ready(desk);
  await expect(desk.getByRole("link", { name: /Marta Gómez/ }).first()).toBeVisible();
  await desk.goto(fichaUrl);
  await ready(desk);
  await expect(desk.getByText("Pedido para vincular una cuenta web")).toBeVisible();
  await expect(desk.getByText(email)).toBeVisible();
  await tap(desk.getByRole("button", { name: "Aprobar (mostró su documento)" }));
  const dialog = desk.getByRole("dialog", { name: "Aprobar el vínculo" });
  await dialog.getByRole("button", { name: /¿Quién aprueba\?/ }).click();
  await desk.getByRole("button", { name: `Rocío ${staffSurname}`, exact: true }).click();
  for (const digit of "3719")
    await dialog.getByRole("button", { name: digit, exact: true }).click();
  await dialog.getByRole("button", { name: "Aprobar" }).click();
  await expect(desk.getByText("Cuenta vinculada")).toBeVisible();
  await expect(desk.getByText("Pedido para vincular una cuenta web")).toHaveCount(0);
  await station.close();

  // 5. La cuenta ahora ve a su hijo.
  await page.goto("/cuenta");
  // El nombre exacto: si ya hay un deslinde publicado, también aparece "Falta firmar el consentimiento de…".
  await expect(page.getByText(new RegExp(`^${kidName}`))).toBeVisible();
});
