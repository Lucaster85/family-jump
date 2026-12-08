import { expect, test, type Page } from "@playwright/test";
import { addDays } from "../../src/core/pricing/week-map";
import { latestEmailCode } from "../helpers/e2e-db";
import { seedBookingPark, seedCustomerBooking, seedPaidSale } from "../helpers/e2e-bookings";
import {
  fillFields,
  finishProfile,
  loginAsSuperadmin,
  ready,
  tap,
  unique,
} from "../helpers/e2e-staff";

// Cancelar y reprogramar (paso RS10 de la etapa 4): el cliente a 360 px y el sistema interno a 768 px.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let park: Awaited<ReturnType<typeof seedBookingPark>>;
let code = "";

test.beforeAll(async () => {
  park = await seedBookingPark({ name: `Sede cambios ${unique()}` });
});

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, "la página tiene scroll horizontal").toBe(false);
}

/** Dentro del panel: avanza `days` días y elige las 17. */
async function pickSeventeen(page: Page, days: number) {
  const sheet = page.getByRole("dialog", { name: "Cambiar día u hora" });
  for (let i = 0; i < days; i++) await sheet.getByRole("button", { name: "Día siguiente" }).click();
  await sheet.getByRole("button", { name: /17:00/ }).click();
  await sheet.getByRole("button", { name: "Cambiar", exact: true }).click();
  await expect(page.getByText("Listo, cambiamos el día y la hora")).toBeVisible();
}

test("a 360 px el cliente cambia el día de su reserva paga", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.42.${Date.now() % 250}.9` });
  const email = `cambios-${Date.now()}@ejemplo.com`;
  await page.goto("/crear-cuenta");
  await ready(page);
  await fillFields(page, {
    Nombre: "Luz Prueba",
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
    Documento: String(28_000_000 + (Date.now() % 9_000_000)),
    Teléfono: "11 5555 9911",
  });
  await finishProfile(page);
  // Dentro de tres días, así faltan más de 24 horas.
  const date = addDays(park.today, 3);
  code = await seedCustomerBooking(email, { ...park, tomorrow: date });
  await seedPaidSale(code, park);

  await page.goto(`/cuenta/reservas/${code}`);
  await ready(page);
  await tap(page.getByRole("button", { name: "Cambiar día u hora" }));
  await pickSeventeen(page, 1);
  await expect(page.getByText(/17:00/).first()).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("a 768 px el personal reprograma y cancela; el cliente queda con saldo a devolver", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await loginAsSuperadmin(page);
  await page.goto(`/admin/reservas/${code}`);
  await ready(page);
  await tap(page.getByRole("button", { name: "Reprogramar" }));
  await pickSeventeen(page, 1);

  await tap(page.getByRole("button", { name: "Cancelar", exact: true }));
  const dialog = page.getByRole("dialog", { name: "Cancelar la reserva" });
  await dialog.getByRole("button", { name: "Cancelar la reserva" }).click();
  await expect(dialog.getByText("Falta el motivo")).toBeVisible();
  await fillFields(page, { Motivo: "Se enfermaron los chicos" });
  await dialog.getByRole("button", { name: "Cancelar la reserva" }).click();
  await expect(page.getByText("Reserva cancelada")).toBeVisible();
  await expect(page.getByText("Cancelada: Se enfermaron los chicos")).toBeVisible();
  await expect(page.getByText(/A devolver/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Reprogramar" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});
