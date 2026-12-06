import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Bloqueos de franjas (paso RS2 de la etapa 4), a 360 px.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let context: BrowserContext;
let admin: Page;
const reason = `Cumpleaños privado ${unique()}`;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

test("a 360 px carga un bloqueo, lo ve en la lista y lo levanta", async () => {
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.goto("/admin/reservas/bloqueos");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nuevo bloqueo" }));
  const sheet = admin.getByRole("dialog", { name: "Nuevo bloqueo" });
  await sheet.getByLabel("Qué hace").selectOption({ label: "Restar lugares" });
  await sheet.getByLabel("Lugares que se restan").fill("20");
  await sheet.getByLabel("Motivo").fill(reason);
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  const card = admin.getByRole("listitem").filter({ hasText: reason });
  await expect(card).toContainText("−20 lugares");
  await expect(card).toContainText("todo el día · Todas las zonas");
  const overflow = await admin.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  await tap(card.getByRole("button", { name: `Levantar ${reason}` }));
  await admin
    .getByRole("dialog", { name: `Levantar «${reason}»` })
    .getByRole("button", { name: "Levantar" })
    .click();
  await expect(card).toBeHidden();
});
