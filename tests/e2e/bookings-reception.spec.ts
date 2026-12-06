import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { seedBookingPark } from "../helpers/e2e-bookings";
import { loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Carga rápida en recepción (paso RS6 de la etapa 4): tablet de recepción (768 px) y celular (360 px).
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
let park: Awaited<ReturnType<typeof seedBookingPark>>;
const family = `Recepción${unique()}`;

test.beforeAll(async ({ browser }, testInfo) => {
  park = await seedBookingPark({ name: `Sede recepción ${unique()}`, family });
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

let taps = 0;
async function count(locator: Locator) {
  taps += 1;
  await tap(locator);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, "la página tiene scroll horizontal").toBe(false);
}

const jumpName = () => `Salto Sede recepción`;

test("a 768 px: un cliente que vuelve con dos chicos y medias, en menos de 8 toques después de buscarlo", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto(`/admin/reservas/nueva?sede=${park.location}&fecha=${park.tomorrow}&hora=15:00`);
  await ready(admin);
  // Buscar al cliente (escribir no cuenta como toque; elegirlo sí).
  await tap(admin.getByLabel("Buscar por documento, teléfono, email o nombre"));
  const picker = admin.getByRole("dialog", { name: /Buscar por documento/ });
  await picker.getByRole("searchbox").fill(family);
  taps = 0;
  await count(picker.getByRole("button", { name: new RegExp(`Ana ${family}`) }));
  const jump = admin.getByRole("group", { name: new RegExp(jumpName()) });
  await count(jump.getByRole("button", { name: /^Sumar/ }));
  await count(jump.getByRole("button", { name: /^Sumar/ }));
  await count(admin.getByRole("button", { name: `Sumar Medias ${family} M` }));
  await expect(admin.getByRole("button", { name: /15:00/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(admin.getByText("Total", { exact: true })).toBeVisible();
  await expect(admin.getByText("$ 23.500").first()).toBeVisible();
  await count(admin.getByRole("button", { name: "Confirmar reserva" }));
  expect(taps).toBeLessThan(8);
  await expect(admin.getByLabel("Código de la reserva")).toBeVisible();
  await expect(admin.getByText("A cobrar $ 23.500 en el local")).toBeVisible();
  await expectNoHorizontalScroll(admin);

  // El detalle: los chicos de la familia aparecen sin volver a cargarlos.
  await tap(admin.getByRole("link", { name: "Ver la reserva" }));
  await expect(admin.getByRole("heading", { name: /Reserva [A-Z2-9]{8}/ })).toBeVisible();
  await tap(admin.getByRole("button", { name: "Cambiar quiénes saltan" }));
  await admin.getByLabel(`Lucía ${family}`).check();
  await admin.getByLabel(`Tomás ${family}`).check();
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin.getByText("Participantes guardados")).toBeVisible();
  await expectNoHorizontalScroll(admin);
});

test("a 360 px: «Sin datos» con 3 personas", async () => {
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.goto(`/admin/reservas/nueva?sede=${park.location}&fecha=${park.tomorrow}&hora=16:00`);
  await ready(admin);
  taps = 0;
  await count(admin.getByRole("button", { name: "Sin datos" }));
  const jump = admin.getByRole("group", { name: new RegExp(jumpName()) });
  for (let i = 0; i < 3; i++) await count(jump.getByRole("button", { name: /^Sumar/ }));
  await expect(admin.getByText("$ 30.000").first()).toBeVisible();
  await count(admin.getByRole("button", { name: "Confirmar reserva" }));
  expect(taps).toBeLessThan(8);
  await expect(admin.getByText("A cobrar $ 30.000 en el local")).toBeVisible();
  await expectNoHorizontalScroll(admin);
});
