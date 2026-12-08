import { expect, test } from "@playwright/test";
import { addDays } from "../../src/core/pricing/week-map";
import { seedBookingPark, seedConfirmedBookings } from "../helpers/e2e-bookings";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Cerrar un día con reservas y pasarlas (paso RS12 de la etapa 4), a 768 px.
test.describe.configure({ timeout: 180_000 });

test("cierra un día con tres reservas y las pasa a otro día", async ({ page }) => {
  const park = await seedBookingPark({ name: `Sede cierre ${unique()}` });
  const closed = addDays(park.today, 2);
  const target = addDays(park.today, 3);
  const codes = await seedConfirmedBookings(park, closed, 3);

  await page.setViewportSize({ width: 768, height: 1024 });
  await loginAsSuperadmin(page);
  await page.goto(`/admin/reservas/cierre?sede=${park.location}&fecha=${closed}`);
  await ready(page);
  await fillFields(page, { Motivo: "Corte de luz" });
  await tap(page.getByRole("button", { name: "Ver las reservas afectadas" }));
  await expect(page.getByText("2. Reservas afectadas (3)")).toBeVisible();
  await tap(page.getByRole("button", { name: "Cerrar el día" }));
  await expect(page.getByText("3. Qué hacer con las reservas (3)")).toBeVisible();
  await page.getByLabel("Pasarlas a otro día").fill(target);
  await tap(page.getByRole("button", { name: "Pasarlas a otro día" }));
  await expect(page.getByText("No queda ninguna reserva por resolver.")).toBeVisible();
  await expect(page.getByText("Pasada al nuevo día.")).toHaveCount(3);
  await expect(page.getByRole("link", { name: codes[0] })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
