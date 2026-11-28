import { expect, test, type Page } from "@playwright/test";
import { E2E_SUPERADMIN } from "../helpers/e2e-global-setup";
import { freshTotpFor } from "../helpers/e2e-totp";
import { totpCode, totpStep } from "../../src/core/staff-auth/totp";

// Un solo recorrido, en orden, porque cada paso deja el estado que necesita el siguiente
// (superadmin configurado, persona creada, puesto enrolado).
test.describe.configure({ mode: "serial", timeout: 120_000 });

const NEW_ROOT_PASSWORD = "clave-nueva-del-superadmin-2026";
let counter = 0;
const unique = () => `${Date.now()}${counter++}`;

// Las pantallas del sistema interno precargan enlaces y nunca quedan "en reposo": se espera la carga y un instante para que se hidraten.
async function ready(page: Page) {
  await page.waitForLoadState("load");
  await page.waitForTimeout(600);
}

const field = (page: Page, label: string) =>
  page.getByLabel(label).filter({ visible: true }).first();

async function fillFields(page: Page, fields: Record<string, string>) {
  await expect(async () => {
    for (const [label, value] of Object.entries(fields)) await field(page, label).fill(value);
    for (const [label, value] of Object.entries(fields))
      await expect(field(page, label)).toHaveValue(value, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
}

/** El superadmin ingresa. Resuelve el paso que toque: cambiar la clave inicial, configurar el segundo factor o ingresar el código. */
async function loginAsSuperadmin(page: Page) {
  await page.goto("/admin/ingresar");
  await ready(page);
  await fillFields(page, { Email: E2E_SUPERADMIN.email, Contraseña: E2E_SUPERADMIN.password });
  // La clave inicial solo sirve una vez; después, la nueva.
  await page.getByRole("button", { name: "Ingresar" }).click();
  const outcome = await Promise.race([
    page
      .getByText("El email o la contraseña no son correctos")
      .waitFor()
      .then(() => "wrong" as const),
    page
      .getByRole("button", { name: "Cambiar contraseña" })
      .waitFor()
      .then(() => "change" as const),
    page
      .getByRole("button", { name: "Confirmar" })
      .waitFor()
      .then(() => "setup" as const),
    page
      .getByLabel("Código")
      .filter({ visible: true })
      .first()
      .waitFor()
      .then(() => "code" as const),
  ]);

  if (outcome === "wrong") {
    await fillFields(page, { Contraseña: NEW_ROOT_PASSWORD });
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.getByLabel("Código").filter({ visible: true }).first().waitFor();
  } else if (outcome === "change") {
    await fillFields(page, { "Contraseña nueva": NEW_ROOT_PASSWORD });
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    await page.getByRole("button", { name: "Confirmar" }).waitFor();
  }

  if (await page.getByRole("button", { name: "Confirmar" }).isVisible()) {
    // Configura el segundo factor con la clave que muestra la pantalla.
    const secret = ((await page.getByTestId("totp-secret").textContent()) ?? "").replace(/\s/g, "");
    await fillFields(page, { "Código de 6 dígitos": totpCode(secret, totpStep(new Date())) });
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByText("Guardá tus códigos de respaldo")).toBeVisible();
    await page.getByRole("button", { name: /Ya los guardé/ }).click();
  } else {
    await fillFields(page, { Código: await freshTotpFor(E2E_SUPERADMIN.email) });
    await page.getByRole("button", { name: "Ingresar" }).click();
  }
  await expect(page).toHaveURL(/\/admin$/);
}

/** La pantalla "no existe" para quien no tiene permiso: se ve la página 404 y nada de su contenido. */
async function expectNotFound(page: Page) {
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Agregar persona" })).toHaveCount(0);
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/admin\/ingresar/);
}

test("sin sesión, /admin/personal lleva al ingreso", async ({ page }) => {
  await page.goto("/admin/personal");
  await expect(page).toHaveURL(/\/admin\/ingresar/);
});

test("el superadmin ingresa con segundo factor, da de alta a una persona con su rol y esa persona entra con la contraseña temporal", async ({
  page,
}) => {
  const email = `recep-${unique()}@ejemplo.com`;
  await loginAsSuperadmin(page);

  // Alta de una persona con su rol, su sede y su usuario.
  await page.goto("/admin/personal");
  await ready(page);
  await page.getByRole("button", { name: "Agregar persona" }).click();
  await fillFields(page, {
    Nombre: "Lucía",
    Apellido: "Recepción",
    "Email (su nombre de usuario)": email,
  });
  await page.getByRole("button", { name: /^Rol/ }).click();
  await page.getByRole("button", { name: "Recepción", exact: true }).click();
  await page.getByRole("button", { name: /^Sede/ }).click();
  await page.getByRole("button", { name: "Sede E2E" }).click();
  await page.getByRole("button", { name: "Agregar", exact: true }).click();

  // La contraseña temporal se muestra UNA vez.
  const temporary = ((await page.getByTestId("temporary-password").textContent()) ?? "").trim();
  expect(temporary).toMatch(/^[A-Za-z0-9]{12}$/);
  await page.getByRole("button", { name: "Ya la anoté" }).click();
  await expect(page).toHaveURL(/\/admin\/personal\/[0-9A-Z]{26}/);
  await logout(page);

  // La persona entra con la temporal, la cambia y opera según su rol.
  await ready(page);
  await fillFields(page, { Email: email, Contraseña: temporary });
  await page.getByRole("button", { name: "Ingresar" }).click();
  await fillFields(page, { "Contraseña nueva": "mi-clave-propia-de-recepcion-1" });
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /^Hola, / })).toBeVisible();

  // Recepción no administra al personal: la pantalla no existe para ella.
  await page.goto("/admin/personal");
  await expectNotFound(page);
  // Y el menú solo muestra lo que le corresponde.
  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
  await expect(nav.getByRole("link", { name: "Personal" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Auditoría" })).toHaveCount(0);
});

test("se enrola un puesto y una persona opera con su PIN; en el puesto no existe la administración", async ({
  page,
}) => {
  await loginAsSuperadmin(page);

  // Una persona que opera solo con PIN, en la sede.
  await page.goto("/admin/personal");
  await ready(page);
  await page.getByRole("button", { name: "Agregar persona" }).click();
  const surname = `Mostrador${unique()}`;
  await fillFields(page, { Nombre: "Nico", Apellido: surname });
  await page.getByRole("button", { name: /^Rol/ }).click();
  await page.getByRole("button", { name: "Recepción", exact: true }).click();
  await page.getByRole("button", { name: /^Sede/ }).click();
  await page.getByRole("button", { name: "Sede E2E" }).click();
  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/personal\/[0-9A-Z]{26}/);
  await ready(page);
  await fillFields(page, { "PIN nuevo (de 4 a 6 números)": "5927" });
  await page.getByRole("button", { name: "Fijar o reiniciar PIN" }).click();
  await expect(page.getByText("PIN guardado")).toBeVisible();

  // Se enrola ESTE navegador como puesto.
  await page.goto("/admin/dispositivos");
  await ready(page);
  await page.getByRole("button", { name: "Enrolar este dispositivo" }).click();
  await fillFields(page, { "Nombre del puesto": "Recepción" });
  await page.getByRole("button", { name: /^Sede/ }).click();
  await page.getByRole("button", { name: "Sede E2E" }).click();
  await page.getByRole("button", { name: "Enrolar", exact: true }).click();
  await expect(page.getByText("Este dispositivo quedó enrolado como puesto")).toBeVisible();
  await logout(page);

  // En el puesto: sin operador activo solo se ve cómo elegir quién opera.
  await page.goto("/admin/operador");
  await ready(page);
  await expect(page.getByRole("heading", { name: "¿Quién opera?" })).toBeVisible();
  await page.getByRole("button", { name: `Nico ${surname}` }).click();
  for (const digit of "1111") await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByText("El PIN no es correcto.")).toBeVisible();

  for (const digit of "5927") await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("button", { name: "Cambiar de operador" })).toBeVisible();

  // Con PIN no existe ninguna pantalla de administración.
  await page.goto("/admin/personal");
  await expectNotFound(page);
  await page.goto("/admin/auditoria");
  await expectNotFound(page);
  await page.goto("/admin/operador");
  await page.getByRole("button", { name: "Cambiar de operador" }).click();
  await expect(page).toHaveURL(/\/admin\/operador/);
  await expect(page.getByRole("heading", { name: "¿Quién opera?" })).toBeVisible();
});
