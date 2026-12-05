import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Unidades de negocio y categorías (paso CA1 de la etapa 3): crear una categoría y su subcategoría,
// reordenar, y que una subcategoría no pueda tener hijas. El superadmin ingresa una vez y comparte la
// sesión: el ingreso tiene límite de intentos.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const jump = `Salto ${tag}`;
const store = `Tienda ${tag}`;

test.beforeAll(async ({ browser }, testInfo) => {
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

async function newCategory(page: Page, name: string, unit: string) {
  await tap(page.getByRole("button", { name: "Nueva categoría" }));
  const sheet = page.getByRole("dialog", { name: "Nueva categoría" });
  await fillFields(page, { Nombre: name });
  await sheet.getByLabel("Unidad de negocio").selectOption({ label: unit });
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

test("muestra las cuatro unidades de negocio iniciales", async () => {
  await admin.goto("/admin");
  await ready(admin);
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await expect(admin.getByRole("heading", { name: "Categorías", level: 1 })).toBeVisible();
  await tap(admin.getByRole("tab", { name: "Unidades de negocio" }));
  await expect(admin.getByText("Sirven para ver las ventas por rubro")).toBeVisible();
  for (const unit of ["Salto", "Tienda", "Eventos", "Gastronomía"])
    await expect(admin.getByRole("button", { name: `Editar ${unit}`, exact: true })).toBeVisible();
  // Una unidad sola en un extremo no se sube.
  await expect(admin.getByRole("button", { name: "Subir Salto", exact: true })).toBeDisabled();
  await expectNoHorizontalScroll(admin);
});

test("carga «Salto > Entradas» y «Tienda > Medias», y reordena las categorías", async () => {
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await newCategory(admin, jump, "Salto");
  await newCategory(admin, store, "Tienda");

  // Subcategoría: ya viene con la unidad de su categoría.
  await tap(admin.getByRole("button", { name: `Agregar subcategoría a ${jump}` }));
  const sheet = admin.getByRole("dialog", { name: "Nueva subcategoría" });
  await expect(sheet.getByLabel("Unidad de negocio")).toHaveValue(/.+/);
  await fillFields(admin, { Nombre: "Entradas" });
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    admin.getByRole("list", { name: `Subcategorías de ${jump}` }).getByText("Entradas"),
  ).toBeVisible();

  await tap(admin.getByRole("button", { name: `Agregar subcategoría a ${store}` }));
  await fillFields(admin, { Nombre: "Medias" });
  await admin
    .getByRole("dialog", { name: "Nueva subcategoría" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(
    admin.getByRole("list", { name: `Subcategorías de ${store}` }).getByText("Medias"),
  ).toBeVisible();

  // Reordenar: la tienda sube por encima del salto, y el orden queda guardado al volver a entrar.
  const position = async (name: string) =>
    admin
      .getByRole("button", { name: /^Editar / })
      .evaluateAll(
        (buttons, wanted) =>
          buttons.map((b) => b.getAttribute("aria-label")).indexOf(`Editar ${wanted}`),
        name,
      );
  expect(await position(jump)).toBeLessThan(await position(store));
  await tap(admin.getByRole("button", { name: `Subir ${store}`, exact: true }));
  await expect.poll(async () => (await position(store)) < (await position(jump))).toBe(true);
  await admin.reload();
  await ready(admin);
  expect(await position(store)).toBeLessThan(await position(jump));
  await expectNoHorizontalScroll(admin);
});

test("una subcategoría no puede tener subcategorías", async () => {
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: `Agregar subcategoría a ${jump}` }));
  const sheet = admin.getByRole("dialog", { name: "Nueva subcategoría" });
  // "Adentro de" solo ofrece categorías de primer nivel: «Entradas» no es una opción.
  const options = await sheet.getByLabel("Adentro de").locator("option").allTextContents();
  expect(options).toContain(jump);
  expect(options).not.toContain("Entradas");
  await admin.keyboard.press("Escape");
});

test("no se archiva una unidad en uso (por una categoría o un producto)", async () => {
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("tab", { name: "Unidades de negocio" }));
  await tap(admin.getByRole("button", { name: "Archivar Tienda", exact: true }));
  const dialog = admin.getByRole("dialog", { name: "Archivar «Tienda»" });
  await dialog.getByRole("button", { name: "Archivar" }).click();
  await expect(dialog.getByRole("alert")).toContainText(/La usan \d+ (categor|producto)/);
  await dialog.getByRole("button", { name: "Cancelar" }).click();
});

test("en tamaño tablet se ve sin desbordes y edita una categoría", async () => {
  await admin.setViewportSize({ width: 768, height: 1024 });
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: `Editar ${store}`, exact: true }));
  const sheet = admin.getByRole("dialog", { name: "Editar categoría" });
  // Tiene subcategorías: no puede ir adentro de otra.
  await expect(sheet.getByLabel("Adentro de")).toBeDisabled();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expectNoHorizontalScroll(admin);
  await admin.setViewportSize({ width: 360, height: 780 });
});

test("las pantallas de la etapa 1 reordenan con el mismo control (preguntas frecuentes)", async () => {
  await admin.goto("/admin/web/preguntas-frecuentes");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Agregar sección" }));
  const section = `Orden ${tag}`;
  await fillFields(admin, { "Nombre de la sección": section });
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByRole("heading", { name: section })).toBeVisible();

  const headings = () => admin.getByRole("heading", { level: 3 }).allTextContents();
  const before = await headings();
  const at = before.indexOf(section);
  // Queda al final: no se puede bajar, sí subir.
  await expect(admin.getByRole("button", { name: `Bajar la sección ${section}` })).toBeDisabled();
  await tap(admin.getByRole("button", { name: `Subir la sección ${section}` }));
  await expect.poll(async () => (await headings()).indexOf(section)).toBe(at - 1);
  await tap(admin.getByRole("button", { name: `Bajar la sección ${section}` }));
  await expect.poll(async () => (await headings()).indexOf(section)).toBe(at);
});
