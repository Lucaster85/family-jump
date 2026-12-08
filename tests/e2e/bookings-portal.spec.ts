import { expect, test, type Page } from "@playwright/test";
import { latestEmailCode } from "../helpers/e2e-db";
import { seedBookingPark, seedCustomerBooking, seedStationStaff } from "../helpers/e2e-bookings";
import {
  fillFields,
  finishProfile,
  loginAsSuperadmin,
  ready,
  tap,
  unique,
} from "../helpers/e2e-staff";

// "Mis reservas" y la pausa rápida de la venta web (paso RS9 de la etapa 4), a 360 px.
test.describe.configure({ mode: "serial", timeout: 180_000 });

const tag = `Portal${unique()}`;
const locationName = `Sede portal ${unique()}`;
let park: Awaited<ReturnType<typeof seedBookingPark>>;

test.beforeAll(async () => {
  park = await seedBookingPark({ name: locationName, socks: true });
  await seedStationStaff(park.location, tag);
});

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, "la página tiene scroll horizontal").toBe(false);
}

test("el cliente ve su reserva confirmada en «Mis reservas»; un código ajeno no existe", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.41.${Date.now() % 250}.9` });
  const email = `portal-${Date.now()}@ejemplo.com`;
  await page.goto("/crear-cuenta");
  await ready(page);
  await fillFields(page, {
    Nombre: "Mora Prueba",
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
    Documento: String(27_000_000 + (Date.now() % 9_000_000)),
    Teléfono: "11 5555 7788",
  });
  await finishProfile(page);
  const code = await seedCustomerBooking(email, park);

  await page.goto("/cuenta");
  await ready(page);
  await expect(page.getByText("Tu próxima reserva")).toBeVisible();
  await page.goto("/cuenta/reservas");
  await ready(page);
  await expect(page.getByText("Confirmada")).toBeVisible();
  await tap(page.getByRole("link", { name: /· 15:00/ }));
  await expect(page.getByLabel("Código de la reserva")).toHaveText(code);
  await expect(page.getByText("Para cancelar, escribinos")).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.goto("/cuenta/reservas/ZZZZZZZZ");
  await expect(page.getByLabel("Código de la reserva")).toHaveCount(0);
});

test("el encargado pausa las medias para la web con su PIN y desaparecen de la reserva", async ({
  browser,
}, testInfo) => {
  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await loginAsSuperadmin(admin);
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
    viewport: { width: 360, height: 780 },
  });
  await station.addCookies((await adminContext.cookies()).filter((c) => c.name === "fj_device"));
  const phone = await station.newPage();
  await phone.goto("/admin/operador");
  await ready(phone);
  await phone.getByRole("button", { name: `Beto ${tag}` }).click();
  for (const digit of "7391") await phone.getByRole("button", { name: digit, exact: true }).click();
  await phone.getByRole("button", { name: "Ingresar" }).click();
  await expect(phone.getByRole("button", { name: "Cambiar de operador" })).toBeVisible();

  await phone.goto("/admin/catalogo/venta-web");
  await ready(phone);
  const card = phone.getByRole("listitem").filter({ hasText: `Medias ${locationName}` });
  const toggle = card.getByRole("switch", { name: "Se vende en la web" });
  await expect(toggle).toBeChecked();
  await tap(toggle);
  const dialog = phone.getByRole("dialog", { name: /Pausar/ });
  await dialog.getByRole("button", { name: /¿Quién aprueba?/ }).click();
  await phone.getByRole("button", { name: new RegExp(`Beto ${tag}`) }).click();
  for (const digit of "7391")
    await dialog.getByRole("button", { name: digit, exact: true }).click();
  await dialog.getByRole("button", { name: "Aprobar" }).click();
  await expect(phone.getByText("Listo: la web ya lo muestra así")).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await expectNoHorizontalScroll(phone);
  await station.close();
  await adminContext.close();
});
