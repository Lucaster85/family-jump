import { expect, test, type Page } from "@playwright/test";
import { latestEmailCode } from "../helpers/e2e-db";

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

test("alta con email: crear la cuenta, verificar el código y entrar a Mi cuenta", async ({
  page,
}) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await verify(page, email);
  await expect(page.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();
  await expect(page.getByText("Ana Prueba")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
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
  await expect(page.getByText(email)).toBeVisible();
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
