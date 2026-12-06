import { expect, test, type Page } from "@playwright/test";

/** Ninguna pantalla puede desbordar horizontalmente (celular primero). */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, "la página tiene scroll horizontal").toBe(false);
}

test("la página de inicio de la web pública se ve bien", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // El pie siempre está, con sus datos y el menú lleva a su ancla.
  await expect(
    page.getByRole("contentinfo").getByRole("heading", { name: "Horarios" }),
  ).toBeVisible();
  // Sin dirección de reserva cargada: con la reserva online disponible (etapa 4, A20; en las pruebas, el
  // módulo de reservas y el pago simulado), el botón lleva a /reservar. Nunca un botón muerto.
  const book = page.getByRole("link", { name: "Reservar" });
  for (const link of await book.all()) await expect(link).toHaveAttribute("href", "/reservar");
  await expectNoHorizontalScroll(page);
});

test("el menú de la web se usa en celular y en escritorio", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.waitForLoadState("load");
  await page.waitForTimeout(500);
  if (isMobile) {
    await page.getByRole("button", { name: "Abrir el menú" }).click();
    await expect(page.getByRole("navigation", { name: "Menú del celular" })).toBeVisible();
    await page.getByRole("link", { name: "Contacto" }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Contacto" })
      .click();
  }
  await expect(page).toHaveURL(/#contacto$/);
  await expectNoHorizontalScroll(page);
});

test("el control de salud responde", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("la página de muestra de componentes se ve y se usa", async ({ page, isMobile }) => {
  await page.goto("/admin/_ui");
  await expect(page.getByRole("heading", { name: "Componentes" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Menú: barra inferior en celular, barra lateral en escritorio.
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.filter({ visible: true })).toHaveCount(1);
  await expect(nav.filter({ visible: true }).getByRole("link", { name: "Reservas" })).toBeVisible();
  if (isMobile) {
    const box = await nav.filter({ visible: true }).boundingBox();
    expect(box?.y ?? 0).toBeGreaterThan(400); // abajo
  }

  // Un campo de monto acepta coma y muestra dos decimales.
  const money = page.getByLabel("Monto");
  await money.fill("1500,5");
  await money.blur();
  await expect(money).toHaveValue("1500.50");

  // Un diálogo se abre y se cierra con Escape.
  await page.getByRole("button", { name: "Confirmación" }).click();
  await expect(page.getByRole("dialog")).toContainText(/no se puede deshacer/i);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
