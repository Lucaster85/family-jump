import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Firma en la tablet del local (paso C4 de la etapa 2): recepción, operando con PIN en un puesto,
// inicia la firma desde la ficha; la tablet queda en una pantalla cerrada, el cliente firma con el dedo
// y la tablet vuelve a pedir el PIN. Se prueba en tamaño tablet.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let adminContext: BrowserContext;
let admin: Page;
const surname = `Firma${unique()}`;
const familyName = `Familia${unique()}`;
const dni = String(20_000_000 + (Number(unique().slice(-6)) % 9_000_000));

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

async function enterPin(page: Page, name: string, pin: string) {
  await page.goto("/admin/operador");
  await ready(page);
  await page.getByRole("button", { name }).click();
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("button", { name: "Cambiar de operador" })).toBeVisible();
}

test("recepción toma la firma en la tablet y la tablet vuelve a pedir el PIN", async ({
  browser,
}, testInfo) => {
  // 1. El admin publica el deslinde.
  await admin.goto("/admin/legales");
  await ready(admin);
  await tap(admin.getByRole("link", { name: /Deslinde de responsabilidad para saltar/ }));
  await ready(admin);
  await admin.getByRole("textbox", { name: "Texto", exact: true }).fill("**Deslinde** de prueba.");
  await tap(admin.getByRole("button", { name: "Guardar borrador" }));
  await expect(admin.getByText(/Estás editando el borrador/)).toBeVisible();
  await tap(admin.getByRole("button", { name: "Publicar" }));
  await admin
    .getByRole("dialog", { name: /Publicar la versión/ })
    .getByRole("button", { name: "Publicar" })
    .click();
  await expect(admin.getByText(/vigente desde el/).first()).toBeVisible();

  // 2. Una persona de recepción con PIN, y este navegador enrolado como puesto.
  await admin.goto("/admin/personal");
  await ready(admin);
  await admin.getByRole("button", { name: "Agregar persona" }).click();
  await fillFields(admin, { Nombre: "Rita", Apellido: surname });
  await pickLookup(admin, /^Rol/, "Recepción");
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(admin).toHaveURL(/\/admin\/personal\/[0-9A-Z]{26}/);
  await ready(admin);
  await fillFields(admin, { "PIN nuevo (de 4 a 6 números)": "4826" });
  await tap(admin.getByRole("button", { name: "Fijar o reiniciar PIN" }));
  await expect(admin.getByText("PIN guardado")).toBeVisible();
  await admin.goto("/admin/dispositivos");
  await ready(admin);
  await admin.getByRole("button", { name: "Enrolar este dispositivo" }).click();
  await fillFields(admin, { "Nombre del puesto": `Tablet ${surname}` });
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Enrolar", exact: true }).click();
  await expect(admin.getByText("Este dispositivo quedó enrolado como puesto")).toBeVisible();

  // 3. La familia.
  await admin.goto("/admin/clientes/nuevo");
  await ready(admin);
  await fillFields(admin, { Nombre: "Laura", Apellido: familyName, Documento: dni });
  await tap(admin.getByRole("button", { name: "Agregar un chico" }));
  await admin.locator("form").getByLabel("Nombre").last().fill("Benja");
  await admin.locator("form").getByLabel("Fecha de nacimiento").last().fill("2018-06-15");
  await tap(admin.getByRole("button", { name: "Guardar" }));
  await expect(admin).toHaveURL(/\/admin\/clientes\/[0-9A-Z]{26}$/);
  const fichaUrl = admin.url();

  // 4. En la tablet (otro navegador con la credencial del puesto), recepción entra con su PIN.
  const station = await browser.newContext({
    ...testInfo.project.use,
    viewport: { width: 768, height: 1024 },
  });
  await station.addCookies((await adminContext.cookies()).filter((c) => c.name === "fj_device"));
  const tablet = await station.newPage();
  await enterPin(tablet, `Rita ${surname}`, "4826");
  await tablet.goto(fichaUrl);
  await ready(tablet);
  await expect(tablet.getByText("Falta firmar")).toBeVisible();
  await tap(tablet.getByRole("button", { name: "Firmar en esta tablet" }));
  const sheet = tablet.getByRole("dialog", { name: "¿A quién cubre la firma?" });
  await expect(sheet.getByRole("checkbox", { name: `Benja ${familyName}` })).toBeChecked();
  await sheet.getByRole("button", { name: "Continuar" }).click();

  // 5. Pantalla cerrada de firma: sin menú, y el operador ya no está.
  await expect(tablet).toHaveURL(/\/firma$/);
  await ready(tablet);
  await expect(tablet.getByRole("navigation")).toHaveCount(0);
  await expect(tablet.getByText(`Por: Benja ${familyName}`)).toBeVisible();
  await tablet.getByRole("checkbox", { name: "Leí y acepto" }).click();
  const canvas = tablet.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await tablet.mouse.move(box.x + 30, box.y + box.height / 2);
  await tablet.mouse.down();
  for (let step = 1; step <= 20; step++)
    await tablet.mouse.move(
      box.x + 30 + step * ((box.width - 60) / 20),
      box.y + box.height / 2 + Math.sin(step / 2) * 40,
    );
  await tablet.mouse.up();
  await tap(tablet.getByRole("button", { name: "Firmar" }));
  await expect(tablet.getByRole("heading", { name: "¡Listo, gracias!" })).toBeVisible();

  // 6. Vuelve a pedir el PIN; la ficha muestra la firma.
  await tablet.getByRole("link", { name: "Volver al puesto" }).click();
  await expect(tablet.getByRole("heading", { name: "¿Quién opera?" })).toBeVisible();
  // El pase sirvió una vez: /firma ya no tiene nada para firmar.
  await tablet.goto("/firma");
  await expect(tablet.getByText("No hay una firma para hacer")).toBeVisible();
  await enterPin(tablet, `Rita ${surname}`, "4826");
  await tablet.goto(fichaUrl);
  await ready(tablet);
  await expect(tablet.getByText(/Firmado hasta el/)).toBeVisible();
  await expect(tablet.getByText(/Tablet de recepción/)).toBeVisible();
  await station.close();
});
