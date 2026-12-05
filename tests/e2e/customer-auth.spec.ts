import { expect, test, type Page } from "@playwright/test";
import { latestEmailCode } from "../helpers/e2e-db";
import { finishProfile } from "../helpers/e2e-staff";

const PASSWORD = "una-clave-larga-123";
let counter = 0;
let ipCounter = 0;

// Cada prueba "viene" de una dirección distinta: el alta de cuentas tiene límite por IP (5 por hora).
test.beforeEach(async ({ context }) => {
  ipCounter += 1;
  await context.setExtraHTTPHeaders({
    "x-forwarded-for": `10.20.${Date.now() % 250}.${ipCounter % 250}`,
  });
});

const uniqueEmail = () => `cliente-${Date.now()}-${counter++}@ejemplo.com`;

/** Espera a que la página termine de hidratarse: lo que se escribe antes se perdería. */
async function ready(page: Page) {
  await page.waitForLoadState("networkidle");
}

/** El campo visible con esa etiqueta (Next conserva ocultas las pantallas anteriores en el DOM). */
const field = (page: Page, label: string) =>
  page.getByLabel(label).filter({ visible: true }).first();

/**
 * Completa campos y verifica que el valor se mantenga: si la página termina de hidratarse
 * a mitad de camino, React reinicia los campos y hay que volver a escribirlos.
 */
async function fillFields(page: Page, fields: Record<string, string>) {
  await expect(async () => {
    for (const [label, value] of Object.entries(fields)) {
      await field(page, label).fill(value);
    }
    for (const [label, value] of Object.entries(fields)) {
      await expect(page.getByLabel(label, { exact: false }).first()).toHaveValue(value, {
        timeout: 500,
      });
    }
  }).toPass({ timeout: 15_000 });
}

async function signUp(page: Page, email: string) {
  await page.goto("/crear-cuenta");
  await ready(page);
  await fillFields(page, { Nombre: "Ana Prueba", Email: email, Contraseña: PASSWORD });
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/verificar-email/);
  await ready(page);
}

async function verify(page: Page, email: string) {
  const code = await latestEmailCode(email);
  await ready(page);
  await fillFields(page, { Código: code });
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/cuenta/);
  await ready(page);
}

test("alta con email: crear la cuenta, verificar el código y completar los datos la primera vez", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);
  // La primera vez, la cuenta pide los datos (con el nombre y el email de la cuenta ya puestos).
  await expect(page).toHaveURL(/\/cuenta\/completar/);
  await expect(page.getByRole("heading", { name: "Completá tus datos" })).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue("Ana");
  await expect(page.getByLabel("Apellido")).toHaveValue("Prueba");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
});

test("ingreso con email y contraseña, y cerrar sesión", async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/ingresar/);
  await ready(page);

  await fillFields(page, { Email: email, Contraseña: PASSWORD });
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/cuenta/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
});

test("una cuenta sin verificar no entra a /cuenta", async ({ page }) => {
  await signUp(page, uniqueEmail());
  await page.goto("/cuenta");
  await expect(page).toHaveURL(/\/ingresar/);
});

test("con un código incorrecto no se verifica", async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  const good = await latestEmailCode(email);
  await fillFields(page, { Código: good === "000000" ? "111111" : "000000" });
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByText("El código no es correcto")).toBeVisible();
  await expect(page).toHaveURL(/\/verificar-email/);
});

test("recuperar la contraseña: el mensaje es el mismo y con el código se elige una nueva", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await page.goto("/recuperar-clave");
  await ready(page);
  await fillFields(page, { Email: email });
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText("Si encontramos tu cuenta")).toBeVisible();

  const code = await latestEmailCode(email);
  await fillFields(page, { Código: code, "Contraseña nueva": "otra-clave-nueva-789" });
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/ingresar/);
  await ready(page);

  await fillFields(page, { Email: email, Contraseña: "otra-clave-nueva-789" });
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/cuenta/);
});

test("recuperar con un email que no existe muestra el mismo mensaje", async ({ page }) => {
  await page.goto("/recuperar-clave");
  await ready(page);
  await fillFields(page, { Email: uniqueEmail() });
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText("Si encontramos tu cuenta")).toBeVisible();
});

test("una cuenta de cliente que abre /admin es rechazada", async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);

  await page.goto("/admin/personal");
  await expect(page).toHaveURL(/\/admin\/ingresar/);
  await expect(page.getByText("Personal", { exact: true })).toHaveCount(0);
});

test("portal: completa sus datos, agrega a su hijo y carga datos para factura", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);
  await expect(page).toHaveURL(/\/cuenta\/completar/);
  const dni = String(20_000_000 + Math.floor(Math.random() * 9_000_000));
  await fillFields(page, { Documento: dni, Teléfono: "11 2345 6789" });
  await finishProfile(page);
  await expect(page.getByRole("heading", { name: "Hola, Ana" })).toBeVisible();

  await page.getByRole("link", { name: "Mi familia" }).click();
  await expect(page).toHaveURL(/\/cuenta\/familia/);
  await ready(page);
  await page.getByRole("button", { name: "Agregar un chico" }).click();
  const sheet = page.getByRole("dialog", { name: "Agregar un chico" });
  await sheet.getByLabel("Nombre").fill("Lucía");
  await sheet.getByLabel("Fecha de nacimiento").fill("2020-01-15");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Lucía Prueba")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  await page.goto("/cuenta");
  // Exacto: si ya hay un deslinde publicado, también aparece "Falta firmar el consentimiento de Lucía Prueba".
  await expect(page.getByText("Lucía Prueba", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Facturación" }).click();
  await ready(page);
  await page.getByRole("button", { name: "Agregar datos para factura A" }).click();
  const billing = page.getByRole("dialog", { name: "Datos para facturar" });
  await billing.getByLabel("CUIT").fill("20-12345678-6");
  await billing.getByLabel("Razón social").fill("Prueba SRL");
  await billing.getByLabel("Domicilio fiscal").fill("Calle 123");
  await billing.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("CUIT 20-12345678-6 · Responsable Inscripto")).toBeVisible();
});

test("portal: acepta WhatsApp al crear la cuenta y prende el email desde Comunicaciones", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);
  await expect(page).toHaveURL(/\/cuenta\/completar/);
  const dni = String(20_000_000 + Math.floor(Math.random() * 9_000_000));
  await fillFields(page, { Documento: dni, Teléfono: "11 2345 6789" });
  // Las casillas de promociones vienen sin tildar.
  const whatsapp = page.getByRole("checkbox", { name: /por WhatsApp/ });
  await expect(whatsapp).not.toBeChecked();
  await whatsapp.click();
  await finishProfile(page);

  await page.getByRole("link", { name: "Comunicaciones" }).click();
  await ready(page);
  await expect(page.getByRole("switch", { name: /por WhatsApp/ })).toBeChecked();
  const emailSwitch = page.getByRole("switch", { name: /por email/ });
  await expect(emailSwitch).not.toBeChecked();
  await emailSwitch.click();
  await expect(page.getByText("Listo, te vamos a escribir")).toBeVisible();
  await expect(emailSwitch).toBeChecked();
});
