import { expect, test, type Page } from "@playwright/test";
import { latestEmailCode } from "../helpers/e2e-db";
import { expireHoldsAfter, seedBookingPark } from "../helpers/e2e-bookings";
import { fillFields, finishProfile, ready, tap } from "../helpers/e2e-staff";

// La reserva web (paso RS8 de la etapa 4) a 360 px, con el pago simulado: el recorrido completo, el retome
// después de entrar y el vencimiento de una retención.
test.describe.configure({ mode: "serial", timeout: 240_000 });

let park: Awaited<ReturnType<typeof seedBookingPark>>;

test.beforeAll(async () => {
  // "A …": la web reserva en la primera sede activa por nombre.
  park = await seedBookingPark({ name: `A Sede web ${Date.now()}`, socks: true });
});

async function chooseUntilExtras(page: Page) {
  await page.goto("/reservar");
  await ready(page);
  const jump = page.getByRole("group", { name: /Salto A Sede web/ });
  await tap(jump.getByRole("button", { name: /^Sumar/ }));
  await tap(jump.getByRole("button", { name: /^Sumar/ }));
  await tap(page.getByRole("button", { name: "Seguir" }));
  await expect(page.getByRole("heading", { name: "¿Qué día?" })).toBeVisible();
  const day = Number(park.tomorrow.slice(8));
  if (park.tomorrow.slice(0, 7) !== park.today.slice(0, 7))
    await tap(page.getByRole("button", { name: "Mes siguiente" }));
  await tap(page.getByRole("button", { name: new RegExp(`^${day} de .*: hay lugar`) }));
  await expect(page.getByRole("heading", { name: "¿A qué hora?" })).toBeVisible();
  const hour = page.getByRole("button", { name: /15:00/ });
  await expect(hour).toContainText("$ 20.000");
  await tap(hour);
  await expect(page.getByRole("heading", { name: "¿Sumás medias?" })).toBeVisible();
}

test("a 360 px: reserva 2 personas y 2 medias, entra con su cuenta, paga y queda confirmada", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.40.${Date.now() % 250}.9` });
  await chooseUntilExtras(page);
  const socks = page.getByRole("group", { name: /Medias A Sede web/ });
  await tap(socks.getByRole("button", { name: /^Sumar/ }));
  await tap(socks.getByRole("button", { name: /^Sumar/ }));
  await tap(page.getByRole("button", { name: "Seguir" }));
  await expect(
    page.getByRole("heading", { name: "Para reservar, entrá con tu cuenta" }),
  ).toBeVisible();

  // Crea su cuenta (Google no está en las pruebas): lo elegido queda guardado y se retoma.
  const email = `reserva-${Date.now()}@ejemplo.com`;
  await page.goto("/crear-cuenta");
  await ready(page);
  await fillFields(page, {
    Nombre: "Rocío Prueba",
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
    Documento: String(26_000_000 + (Date.now() % 9_000_000)),
    Teléfono: "11 5555 4321",
  });
  await finishProfile(page);

  await page.goto("/reservar");
  await ready(page);
  await expect(page.getByRole("heading", { name: "¿Quiénes saltan?" })).toBeVisible();
  await tap(page.getByRole("button", { name: "Lo digo después" }));
  await expect(page.getByRole("heading", { name: "Revisá tu reserva" })).toBeVisible();
  await expect(page.getByText("$ 27.000")).toBeVisible();
  await expect(page.getByText("Llegá 15 minutos antes.")).toBeVisible();
  await tap(page.getByRole("button", { name: "Reservar y pagar" }));

  // El checkout simulado.
  await expect(page).toHaveURL(/\/reservar\/pago-simulado\/[0-9A-Z]{26}$/);
  await ready(page);
  await tap(page.getByRole("button", { name: "Aprobar" }));
  await expect(page).toHaveURL(/\/reservar\/listo\/[A-Z2-9]{8}$/);
  await expect(page.getByText("Confirmada")).toBeVisible();
  await expect(page.getByLabel("Código de la reserva")).toBeVisible();
  await expect(page.getByText("Llegá 15 minutos antes.")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  // Una segunda reserva sin pagar: a los 15 minutos se vence.
  await chooseUntilExtras(page);
  await tap(page.getByRole("button", { name: "No, gracias" }));
  await tap(page.getByRole("button", { name: "Lo digo después" }));
  await tap(page.getByRole("button", { name: "Reservar y pagar" }));
  await expect(page).toHaveURL(/\/reservar\/pago-simulado\//);
  const code = (await page.getByTestId("booking-code").textContent())!.trim();
  expect(await expireHoldsAfter(16)).toBeGreaterThanOrEqual(1);
  await page.goto(`/reservar/listo/${code}`);
  await ready(page);
  await expect(page.getByText("Se venció el tiempo para pagar")).toBeVisible();
});
