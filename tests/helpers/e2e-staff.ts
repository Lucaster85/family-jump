import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { totpCode, totpStep } from "../../src/core/staff-auth/totp";
import { E2E_SUPERADMIN, SUPERADMIN_STATE_DIR } from "./e2e-global-setup";
import { freshTotpFor } from "./e2e-totp";

export const NEW_ROOT_PASSWORD = "clave-nueva-del-superadmin-2026";
let counter = 0;
export const unique = () => `${Date.now()}${counter++}`;

// Las pantallas del sistema interno precargan enlaces y nunca quedan "en reposo": se espera la carga y un instante para que se hidraten.
export async function ready(page: Page) {
  await page.waitForLoadState("load");
  await page.waitForTimeout(600);
}

/**
 * Toca un elemento llevándolo antes al medio de la pantalla. En celular, el menú de abajo es fijo y
 * Playwright puede dejar el botón justo detrás de él; una persona simplemente seguiría bajando.
 */
export async function tap(locator: Locator) {
  await locator.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await locator.click();
}

export const field = (page: Page, label: string) =>
  page.getByLabel(label).filter({ visible: true }).first();

export async function fillFields(page: Page, fields: Record<string, string>) {
  await expect(async () => {
    for (const [label, value] of Object.entries(fields)) {
      // Se espera a que React haya tomado el campo (hidratación): si se escribe antes, el DOM queda con
      // el texto pero el estado de React vacío, y los botones que dependen de él siguen deshabilitados.
      await expect
        .poll(
          () =>
            field(page, label).evaluate((node) =>
              Object.keys(node).some((key) => key.startsWith("__reactProps$")),
            ),
          { timeout: 5000 },
        )
        .toBe(true);
      await field(page, label).fill(value);
    }
    // Se verifica dos veces, con una pausa en el medio: si la página termina de hidratarse recién ahí,
    // React reinicia los campos y hay que volver a escribirlos.
    for (let check = 0; check < 2; check++) {
      for (const [label, value] of Object.entries(fields))
        await expect(field(page, label)).toHaveValue(value, { timeout: 500 });
      if (check === 0) await page.waitForTimeout(400);
    }
  }).toPass({ timeout: 20_000 });
}

/**
 * Sesión del superadmin compartida entre los archivos de pruebas de una misma corrida: el ingreso
 * tiene límite de intentos (10 cada 15 minutos) y cada archivo que ingresa de nuevo gasta dos. La base
 * se recrea en cada corrida (y el archivo se borra), así que una sesión vieja nunca sirve.
 */
const stateFile = (page: Page) =>
  path.join(SUPERADMIN_STATE_DIR, `superadmin-${page.viewportSize()?.width ?? "x"}.json`);

/** El superadmin ingresa (o reutiliza la sesión de esta corrida). */
export async function loginAsSuperadmin(page: Page) {
  const file = stateFile(page);
  if (existsSync(file)) {
    await page.context().addCookies(JSON.parse(readFileSync(file, "utf8")));
    await page.goto("/admin");
    if (/\/admin$/.test(new URL(page.url()).pathname)) return;
  }
  await loginAsSuperadminFresh(page);
  mkdirSync(SUPERADMIN_STATE_DIR, { recursive: true });
  const cookies = (await page.context().cookies()).filter((cookie) => cookie.name === "fj_staff");
  writeFileSync(file, JSON.stringify(cookies));
}

/** El superadmin ingresa. Resuelve el paso que toque: cambiar la clave inicial, configurar el segundo factor o ingresar el código. */
async function loginAsSuperadminFresh(page: Page) {
  await page.goto("/admin/ingresar");
  await ready(page);
  await fillFields(page, { Email: E2E_SUPERADMIN.email, Contraseña: E2E_SUPERADMIN.password });
  // La clave inicial solo sirve una vez; después, la nueva.
  await page.getByRole("button", { name: "Ingresar" }).click();
  // Se espera (sin dejar promesas colgadas) a ver qué paso muestra la pantalla.
  const outcome = await (async () => {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      if (await page.getByText("El email o la contraseña no son correctos").isVisible())
        return "wrong" as const;
      if (await page.getByRole("button", { name: "Cambiar contraseña" }).isVisible())
        return "change" as const;
      if (await page.getByRole("button", { name: "Confirmar" }).isVisible())
        return "setup" as const;
      if (await page.getByLabel("Código").filter({ visible: true }).first().isVisible())
        return "code" as const;
      await page.waitForTimeout(150);
    }
    throw new Error("El ingreso no mostró ningún paso conocido");
  })();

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
    await expect(page.getByTestId("qr-code")).toBeVisible();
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
export async function expectNotFound(page: Page) {
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Agregar persona" })).toHaveCount(0);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/admin\/ingresar/);
}

/**
 * Termina la primera entrada al portal: si hay términos o privacidad publicados (otra prueba de la misma
 * corrida pudo publicarlos), los acepta; guarda y pasa la pantalla "¿Ya eras cliente?".
 */
export async function finishProfile(page: Page) {
  const accept = page.getByRole("checkbox", { name: /^Acepto/ });
  if (await accept.isVisible()) await accept.click();
  await page.getByRole("button", { name: "Guardar y seguir" }).click();
  await expect(page).toHaveURL(/\/cuenta\/vincular/);
  await page.getByRole("link", { name: "Seguir a mi cuenta" }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
}
