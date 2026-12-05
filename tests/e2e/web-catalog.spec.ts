import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { fillFields, loginAsSuperadmin, ready, tap, unique } from "../helpers/e2e-staff";

// Bloques "Precios y packs" y "Promociones" (paso CA7 de la etapa 3): publicar una página con los dos y
// verla en la web sin sesión. El superadmin ingresa una vez.
test.describe.configure({ mode: "serial", timeout: 180_000 });

let context: BrowserContext;
let admin: Page;
const tag = unique();
const product = `Cumple ${tag}`;
const slug = `precios-${tag}`;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext(testInfo.project.use);
  admin = await context.newPage();
  await loginAsSuperadmin(admin);
});
test.afterAll(async () => {
  await context.close();
});

async function pick(
  page: Page,
  scope: ReturnType<Page["getByRole"]> | Page,
  label: string,
  name: string,
) {
  await scope.getByRole("button", { name: new RegExp(label) }).click();
  const picker = page.getByRole("dialog", { name: label });
  await picker.getByRole("searchbox").fill(name);
  await picker.getByRole("button", { name, exact: true }).click();
}

test("publica una página con precios y promociones y la web los muestra", async ({
  browser,
}, testInfo) => {
  // Catálogo: un producto que se vende en la web, con una regla de viernes, y una promo para la web.
  const category = `Eventos ${tag}`;
  await admin.goto("/admin/catalogo/categorias");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva categoría" }));
  await fillFields(admin, { Nombre: category });
  await admin
    .getByRole("dialog", { name: "Nueva categoría" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(admin.getByText(category, { exact: true })).toBeVisible();

  await admin.goto("/admin/catalogo/nuevo");
  await ready(admin);
  await tap(admin.getByRole("button", { name: /^Producto/ }));
  await fillFields(admin, { Nombre: product, Precio: "20000" });
  await admin.getByLabel("Categoría").selectOption({ label: category });
  await admin.getByLabel("Unidad de negocio").selectOption({ label: "Eventos" });
  await tap(admin.getByRole("switch", { name: "Se vende en la web" }));
  await tap(admin.getByRole("button", { name: "Guardar", exact: true }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/[0-9A-Z]{26}$/);

  await admin.goto("/admin/catalogo/promociones/nueva");
  await ready(admin);
  await fillFields(admin, { Nombre: `2x1 ${tag}` });
  await pick(admin, admin, "Agregar un producto", product);
  await tap(admin.getByText("En la web", { exact: true }));
  await tap(admin.getByRole("switch", { name: "Mostrar en la web" }));
  await tap(admin.getByRole("button", { name: "Guardar y activar" }));
  await expect(admin).toHaveURL(/\/admin\/catalogo\/promociones\/[0-9A-Z]{26}$/);

  // La página, con los dos bloques.
  await admin.goto("/admin/web/paginas");
  await ready(admin);
  await tap(admin.getByRole("button", { name: "Nueva página" }));
  await fillFields(admin, { Título: `Precios ${tag}`, Dirección: slug });
  await admin.getByRole("button", { name: "Crear" }).click();
  await expect(admin).toHaveURL(/\/admin\/web\/paginas\/[0-9A-Z]{26}/);
  await ready(admin);

  await tap(admin.getByRole("button", { name: "Agregar bloque" }));
  await admin.getByRole("button", { name: /^Precios y packs/ }).click();
  const sheet = admin.getByRole("dialog").last();
  await pick(admin, sheet, "Agregar un producto", product);
  await expect(sheet.getByText(product)).toBeVisible();
  await sheet.getByRole("button", { name: "Listo" }).click();

  await tap(admin.getByRole("button", { name: "Agregar bloque" }));
  await admin.getByRole("button", { name: /^Promociones/ }).click();
  await admin.getByRole("dialog").last().getByRole("button", { name: "Listo" }).click();

  await tap(admin.getByRole("button", { name: "Publicar", exact: true }));
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar" }).click();
  await expect(admin.getByText("Publicada").first()).toBeVisible();

  // Sin sesión, en otro navegador.
  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto(`/${slug}`);
  await ready(page);
  await expect(page.getByRole("heading", { name: product })).toBeVisible();
  await expect(page.getByText("$ 20.000")).toBeVisible();
  await expect(page.getByText("Precios finales con IVA incluido.")).toBeVisible();
  await expect(page.getByText(`2x1 ${tag}`)).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  await visitor.close();

  // Limpieza: se saca de la web.
  await admin.getByRole("button", { name: "Sacar de la web" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Sacar" }).click();
});
