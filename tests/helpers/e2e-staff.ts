import { expect, type Page } from "@playwright/test";
import { totpCode, totpStep } from "../../src/core/staff-auth/totp";
import { E2E_SUPERADMIN } from "./e2e-global-setup";
import { freshTotpFor } from "./e2e-totp";

export const NEW_ROOT_PASSWORD = "clave-nueva-del-superadmin-2026";
let counter = 0;
export const unique = () => `${Date.now()}${counter++}`;

// Las pantallas del sistema interno precargan enlaces y nunca quedan "en reposo": se espera la carga y un instante para que se hidraten.
export async function ready(page: Page) {
  await page.waitForLoadState("load");
  await page.waitForTimeout(600);
}

export const field = (page: Page, label: string) =>
  page.getByLabel(label).filter({ visible: true }).first();

export async function fillFields(page: Page, fields: Record<string, string>) {
  await expect(async () => {
    for (const [label, value] of Object.entries(fields)) await field(page, label).fill(value);
    for (const [label, value] of Object.entries(fields))
      await expect(field(page, label)).toHaveValue(value, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
}

/** El superadmin ingresa. Resuelve el paso que toque: cambiar la clave inicial, configurar el segundo factor o ingresar el código. */
export async function loginAsSuperadmin(page: Page) {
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
