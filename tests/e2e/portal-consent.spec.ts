import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { latestEmailCode } from "../helpers/e2e-db";
import { fillFields, loginAsSuperadmin, ready, tap } from "../helpers/e2e-staff";

// Firmar el consentimiento desde el celular (paso C6 de la etapa 2): el admin publica el deslinde; el
// cliente ve el aviso en su cuenta, firma con el dedo por su hijo y ve el estado y su firma.
test.describe.configure({ mode: "serial", timeout: 150_000 });

let adminContext: BrowserContext;
let admin: Page;

test.beforeAll(async ({ browser }, testInfo) => {
  adminContext = await browser.newContext(testInfo.project.use);
  admin = await adminContext.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await adminContext.close();
});

async function drawSignature(page: Page) {
  const canvas = page.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 20; step++)
    await page.mouse.move(
      box.x + 20 + step * ((box.width - 40) / 20),
      box.y + box.height / 2 + Math.sin(step / 2) * 40,
    );
  await page.mouse.up();
}

test("el cliente firma desde el celular y ve a su hijo con la firma al día", async ({ page }) => {
  // 1. El admin publica el deslinde.
  await admin.goto("/admin/legales");
  await ready(admin);
  await tap(admin.getByRole("link", { name: /Deslinde de responsabilidad para saltar/ }));
  await ready(admin);
  await admin
    .getByRole("textbox", { name: "Texto", exact: true })
    .fill("**Deslinde** para firmar desde el celular.");
  await tap(admin.getByRole("button", { name: "Guardar borrador" }));
  await expect(admin.getByText(/Estás editando el borrador/)).toBeVisible();
  await tap(admin.getByRole("button", { name: "Publicar" }));
  await admin
    .getByRole("dialog", { name: /Publicar la versión/ })
    .getByRole("button", { name: "Publicar" })
    .click();
  await expect(admin.getByText(/vigente desde el/).first()).toBeVisible();

  // 2. Un cliente nuevo (cada prueba "viene" de una IP propia: el alta tiene límite por IP).
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.30.${Date.now() % 250}.7` });
  const email = `firma-${Date.now()}@ejemplo.com`;
  await page.goto("/crear-cuenta");
  await ready(page);
  await fillFields(page, {
    Nombre: "Paula Prueba",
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
  await fillFields(page, {
    Documento: String(25_000_000 + (Date.now() % 9_000_000)),
    Teléfono: "11 5555 1234",
  });
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page).toHaveURL(/\/cuenta$/);

  // 3. Carga a su hijo.
  await page.goto("/cuenta/familia");
  await ready(page);
  await page.getByRole("button", { name: "Agregar un chico" }).click();
  const sheet = page.getByRole("dialog", { name: "Agregar un chico" });
  await sheet.getByLabel("Nombre").fill("Joaquín");
  await sheet.getByLabel("Fecha de nacimiento").fill("2018-09-20");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Joaquín Prueba")).toBeVisible();

  // 4. La cuenta avisa que falta firmar; firma con el dedo.
  await page.goto("/cuenta");
  await expect(page.getByText(/Falta firmar el consentimiento/)).toBeVisible();
  await page.getByRole("link", { name: "Firmar", exact: true }).click();
  await expect(page).toHaveURL(/\/cuenta\/consentimiento/);
  await ready(page);
  await expect(page.getByRole("checkbox", { name: "Joaquín Prueba" })).toBeChecked();
  await page.getByRole("button", { name: "Seguir" }).click();
  await expect(page.getByText("Por: Joaquín Prueba")).toBeVisible();
  await page.getByRole("checkbox", { name: "Leí y acepto" }).click();
  await drawSignature(page);
  await tap(page.getByRole("button", { name: "Firmar" }));
  await expect(page.getByText("Quedaron cubiertos: Joaquín Prueba.")).toBeVisible();

  // 5. El estado y la firma.
  await page.goto("/cuenta");
  await expect(page.getByText(/Falta firmar el consentimiento/)).toHaveCount(0);
  await expect(page.getByText(/Firmado hasta el/)).toBeVisible();
  await page.getByRole("link", { name: "Consentimientos" }).click();
  await expect(
    page.getByText(/Deslinde de responsabilidad para saltar · versión \d+/),
  ).toBeVisible();
  await expect(page.getByText("Cubre a: Joaquín Prueba")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
