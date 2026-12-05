import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Textos legales (paso C3 de la etapa 2): editar el borrador, publicar y verlo en la web.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let context: BrowserContext;
let admin: Page;
const marker = `Texto de prueba ${unique()}`;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

test("edita y publica los términos, y la web los muestra con su enlace en el pie", async ({
  page,
}) => {
  await admin.goto("/admin/legales");
  await ready(admin);
  await tap(admin.getByRole("link", { name: /Términos y condiciones de la web/ }));
  await ready(admin);
  const text = admin.getByRole("textbox", { name: "Texto", exact: true });
  await text.fill(`**Condiciones** de uso.\n\n${marker}`);
  await tap(admin.getByRole("button", { name: "Guardar borrador" }));
  const draft = admin.getByText(/Estás editando el borrador de la versión \d+/);
  await expect(draft).toBeVisible();
  const version = /versión (\d+)/.exec((await draft.textContent()) ?? "")?.[1];
  await tap(admin.getByRole("button", { name: "Publicar" }));
  const sheet = admin.getByRole("dialog", { name: /Publicar la versión/ });
  await sheet.getByRole("button", { name: "Publicar" }).click();
  // La versión nueva: en la segunda corrida (escritorio) la anterior ya está publicada.
  await expect(admin.getByText(`Versión ${version}, vigente desde el`).first()).toBeVisible();

  await page.goto("/terminos");
  await expect(
    page.getByRole("heading", { name: "Términos y condiciones de la web" }),
  ).toBeVisible();
  await expect(page.getByText(marker)).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Textos legales" })
      .getByRole("link", { name: /Términos/ }),
  ).toHaveAttribute("href", "/terminos");
  // La privacidad todavía no se publicó: no existe.
  // (La respuesta llega en partes, así que se mira la página "no existe", no el código de estado.)
  await page.goto("/privacidad");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});
