import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { seedBookingPark } from "../helpers/e2e-bookings";
import { loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// El tablero de reservas y la pieza en vivo (paso RS5 de la etapa 4), a 360 y 768 px.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
let park: Awaited<ReturnType<typeof seedBookingPark>>;

test.beforeAll(async ({ browser }, testInfo) => {
  park = await seedBookingPark({ name: `Sede tablero ${unique()}`, occupy: 42 });
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, "la página tiene scroll horizontal").toBe(false);
}

for (const width of [360, 768]) {
  test(`a ${width} px: ve el día, abre un turno y se recupera de un corte de red`, async () => {
    await admin.setViewportSize({ width, height: width === 360 ? 780 : 1024 });
    await admin.goto(`/admin/reservas?sede=${park.location}`);
    await ready(admin);
    await expect(admin.getByText(/Actualizado hace/)).toBeVisible();
    await tap(admin.getByRole("button", { name: "Día siguiente" }));
    const slot = admin.getByRole("button", { name: /Turno de 15:00 a 15:50/ });
    await expect(slot).toBeVisible();
    await expect(slot.getByRole("meter")).toHaveAccessibleName("42 de 60 · Libre");
    await expectNoHorizontalScroll(admin);

    await tap(slot);
    const sheet = admin.getByRole("dialog", { name: /15:00 a 15:50/ });
    await expect(sheet.getByRole("list", { name: "Reservas del turno" })).toContainText(
      "Sin datos",
    );
    await expect(sheet.getByRole("link", { name: "Bloquear" })).toBeVisible();
    await admin.keyboard.press("Escape");

    // Corte de red: aparece "Sin conexión" y, al volver, se actualiza sola.
    await context.setOffline(true);
    await expect(admin.getByText("Sin conexión: lo que ves puede estar viejo")).toBeVisible({
      timeout: 20_000,
    });
    await context.setOffline(false);
    await expect(admin.getByText("Sin conexión: lo que ves puede estar viejo")).toBeHidden({
      timeout: 20_000,
    });

    await tap(admin.getByRole("tab", { name: "Semana" }));
    await expect(admin.getByRole("list", { name: "Ocupación de la semana" })).toBeVisible();
    await tap(admin.getByRole("tab", { name: "Ahora" }));
    await expect(admin.getByRole("heading", { name: /Área principal/ })).toBeVisible();
    await expectNoHorizontalScroll(admin);
  });
}

test("«Reservas» está en el menú de abajo del celular", async () => {
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.goto("/admin");
  await ready(admin);
  const nav = admin.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
  await expect(nav.getByRole("link", { name: "Reservas" })).toBeVisible();
});
