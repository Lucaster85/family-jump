import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { seedBookingPark, seedStationStaff } from "../helpers/e2e-bookings";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Descuento con autorización (paso RS7 de la etapa 4), en la tablet de recepción (768 px): recepción
// (tope 10 %) carga un 15 % y lo autoriza el encargado con su PIN.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let adminContext: BrowserContext;
let admin: Page;
const tag = `Descuento${unique()}`;
const locationName = `Sede descuentos ${unique()}`;
let park: Awaited<ReturnType<typeof seedBookingPark>>;

test.beforeAll(async ({ browser }, testInfo) => {
  park = await seedBookingPark({ name: locationName });
  await seedStationStaff(park.location, tag);
  adminContext = await browser.newContext(testInfo.project.use);
  admin = await adminContext.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await adminContext.close();
});

async function enterPin(page: Page, name: string, pin: string) {
  await page.goto("/admin/operador");
  await ready(page);
  await page.getByRole("button", { name }).click();
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("button", { name: "Cambiar de operador" })).toBeVisible();
}

test("recepción hace 15 % con la autorización del encargado", async ({ browser }, testInfo) => {
  // Este navegador queda enrolado como puesto de la sede.
  await admin.goto("/admin/dispositivos");
  await ready(admin);
  await admin.getByRole("button", { name: "Enrolar este dispositivo" }).click();
  await fillFields(admin, { "Nombre del puesto": `Tablet ${tag}` });
  await admin.getByRole("button", { name: /^Sede/ }).click();
  await admin.getByRole("button", { name: locationName, exact: true }).click();
  await admin.getByRole("button", { name: "Enrolar", exact: true }).click();
  await expect(admin.getByText("Este dispositivo quedó enrolado como puesto")).toBeVisible();

  const station = await browser.newContext({
    ...testInfo.project.use,
    viewport: { width: 768, height: 1024 },
  });
  await station.addCookies((await adminContext.cookies()).filter((c) => c.name === "fj_device"));
  const tablet = await station.newPage();
  await enterPin(tablet, `Ana ${tag}`, "2468");

  await tablet.goto(
    `/admin/reservas/nueva?sede=${park.location}&fecha=${park.tomorrow}&hora=15:00`,
  );
  await ready(tablet);
  await tap(tablet.getByRole("button", { name: "Sin datos" }));
  const jump = tablet.getByRole("group", { name: /Salto Sede descuentos/ });
  await tap(jump.getByRole("button", { name: /^Sumar/ }));
  await tap(jump.getByRole("button", { name: /^Sumar/ }));
  await expect(tablet.getByText("$ 20.000").first()).toBeVisible();

  await tap(tablet.getByRole("button", { name: "Hacer un descuento" }));
  const sheet = tablet.getByRole("dialog", { name: "Hacer un descuento" });
  await sheet.getByLabel("Porcentaje").fill("15");
  await sheet.getByLabel("Motivo").fill("Cumpleaños del nene");
  await expect(
    sheet.getByText("Necesitás la autorización de alguien con un tope mayor."),
  ).toBeVisible();
  await expect(sheet.getByText(/\$ 17\.000 · 15 %/)).toBeVisible();
  await sheet.getByRole("button", { name: "Pedir autorización" }).click();
  await expect(tablet.getByText("$ 17.000").first()).toBeVisible();

  await tap(tablet.getByRole("button", { name: "Confirmar reserva" }));
  const approval = tablet.getByRole("dialog", { name: "Autorizar el descuento" });
  await approval.getByRole("button", { name: /¿Quién aprueba?/ }).click();
  await tablet.getByRole("button", { name: new RegExp(`Beto ${tag}`) }).click();
  for (const digit of "7391")
    await approval.getByRole("button", { name: digit, exact: true }).click();
  await approval.getByRole("button", { name: "Aprobar" }).click();
  await expect(tablet.getByText("A cobrar $ 17.000 en el local")).toBeVisible();
  const overflow = await tablet.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  await station.close();
});
