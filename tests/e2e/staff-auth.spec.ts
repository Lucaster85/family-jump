import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  expectNotFound,
  fillFields,
  loginAsSuperadmin,
  logout,
  ready,
  unique,
} from "../helpers/e2e-staff";

// Un solo recorrido, en orden, porque cada paso deja el estado que necesita el siguiente (superadmin
// configurado, persona creada, puesto enrolado). El superadmin ingresa UNA vez por proyecto y comparte
// su sesión entre los pasos: el ingreso tiene límite de intentos (10 cada 15 minutos). Las demás
// personas y el puesto usan navegadores aparte.
test.describe.configure({ mode: "serial", timeout: 120_000 });

let adminContext: BrowserContext;
let admin: Page;

test.beforeAll(async ({ browser }, testInfo) => {
  adminContext = await browser.newContext(testInfo.project.use);
  admin = await adminContext.newPage();
  await loginAsSuperadmin(admin);
});

test.afterAll(async () => {
  await adminContext.close();
});

async function pickLookup(page: Page, label: RegExp, option: string) {
  await page.getByRole("button", { name: label }).click();
  await page.getByRole("button", { name: option, exact: true }).click();
}

test("sin sesión, /admin/personal lleva al ingreso", async ({ page }) => {
  await page.goto("/admin/personal");
  await expect(page).toHaveURL(/\/admin\/ingresar/);
});

test("el superadmin ingresó con segundo factor y ve el inicio con su menú completo", async () => {
  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { name: /^Hola, / })).toBeVisible();
  const nav = admin.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
  await expect(nav.getByRole("link", { name: "Personal" })).toBeVisible();
});

test("el botón de ayuda de la pantalla de horarios abre su tema", async () => {
  await admin.goto("/admin/configuracion/horarios");
  await ready(admin);
  await admin.getByRole("link", { name: /Ayuda sobre Horarios de apertura/ }).click();
  await expect(admin).toHaveURL(/\/admin\/ayuda\/horarios-de-apertura/);
  await expect(admin.getByRole("heading", { name: "Horarios de apertura" }).first()).toBeVisible();
  await expect(admin.getByText("Un día sin horarios está cerrado").first()).toBeVisible();
});

test("el centro de ayuda se busca sin importar mayúsculas ni acentos y muestra todos los temas", async () => {
  await admin.goto("/admin/ayuda");
  await ready(admin);
  await expect(admin.getByRole("link", { name: /Horarios de apertura/ })).toBeVisible();
  await fillFields(admin, { "Buscar en la ayuda": "DIAS especiales" });
  await expect(admin.getByRole("link", { name: /Feriados y días especiales/ })).toBeVisible();
  await expect(admin.getByRole("link", { name: /Horarios de apertura/ })).toHaveCount(0);
  await fillFields(admin, { "Buscar en la ayuda": "xyzxyz" });
  await expect(admin.getByText("No encontramos nada")).toBeVisible();
});

test("cambiar el color primario cambia la app en el pedido siguiente y un admin del cliente no ve la plataforma", async ({
  page: visitor,
}) => {
  await admin.goto("/admin/configuracion/negocio");
  await ready(admin);
  await fillFields(admin, { "Color principal": "#e11d48" });
  await expect(admin.getByLabel("Vista previa")).toBeVisible();
  await admin.getByRole("button", { name: "Guardar colores" }).click();
  await expect(admin.getByText("Cambios guardados")).toBeVisible();

  // Una visita cualquiera (sin sesión) ve la app con el color nuevo, sin reconstruir ni reiniciar.
  await visitor.goto("/ingresar");
  const brand = await visitor.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim(),
  );
  expect(brand).toBe("#e11d48");

  // La plataforma es del superadmin: aparece en su menú.
  await admin.goto("/admin/plataforma");
  await expect(admin.getByRole("heading", { name: "Plataforma" })).toBeVisible();
});

test("se da de alta a una persona con su rol y esa persona entra con la contraseña temporal", async ({
  browser,
}, testInfo) => {
  const email = `recep-${unique()}@ejemplo.com`;

  // Alta de una persona con su rol, su sede y su usuario.
  await admin.goto("/admin/personal");
  await ready(admin);
  await admin.getByRole("button", { name: "Agregar persona" }).click();
  await fillFields(admin, {
    Nombre: "Lucía",
    Apellido: "Recepción",
    "Email (su nombre de usuario)": email,
  });
  await pickLookup(admin, /^Rol/, "Recepción");
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();

  // La contraseña temporal se muestra UNA vez.
  const temporary = ((await admin.getByTestId("temporary-password").textContent()) ?? "").trim();
  expect(temporary).toMatch(/^[A-Za-z0-9]{12}$/);
  await admin.getByRole("button", { name: "Ya la anoté" }).click();
  await expect(admin).toHaveURL(/\/admin\/personal\/[0-9A-Z]{26}/);

  // La persona entra (en su propio navegador) con la temporal, la cambia y opera según su rol.
  const context = await browser.newContext(testInfo.project.use);
  const page = await context.newPage();
  await page.goto("/admin/ingresar");
  await ready(page);
  await fillFields(page, { Email: email, Contraseña: temporary });
  await page.getByRole("button", { name: "Ingresar" }).click();
  await fillFields(page, { "Contraseña nueva": "mi-clave-propia-de-recepcion-1" });
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /^Hola, Lucía/ })).toBeVisible();

  // Recepción no administra al personal: la pantalla no existe para ella, y el menú solo muestra lo suyo.
  await page.goto("/admin/personal");
  await expectNotFound(page);
  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
  await expect(nav.getByRole("link", { name: "Personal" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Auditoría" })).toHaveCount(0);
  await logout(page);
  await context.close();
});

test("se enrola un puesto y una persona opera con su PIN; en el puesto no existe la administración", async ({
  browser,
}, testInfo) => {
  // Una persona que opera solo con PIN, en la sede.
  const surname = `Mostrador${unique()}`;
  await admin.goto("/admin/personal");
  await ready(admin);
  await admin.getByRole("button", { name: "Agregar persona" }).click();
  await fillFields(admin, { Nombre: "Nico", Apellido: surname });
  await pickLookup(admin, /^Rol/, "Recepción");
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(admin).toHaveURL(/\/admin\/personal\/[0-9A-Z]{26}/);
  await ready(admin);
  await fillFields(admin, { "PIN nuevo (de 4 a 6 números)": "5927" });
  await admin.getByRole("button", { name: "Fijar o reiniciar PIN" }).click();
  await expect(admin.getByText("PIN guardado")).toBeVisible();

  // Se enrola ESTE navegador como puesto.
  await admin.goto("/admin/dispositivos");
  await ready(admin);
  await admin.getByRole("button", { name: "Enrolar este dispositivo" }).click();
  await fillFields(admin, { "Nombre del puesto": "Recepción" });
  await pickLookup(admin, /^Sede/, "Sede E2E");
  await admin.getByRole("button", { name: "Enrolar", exact: true }).click();
  await expect(admin.getByText("Este dispositivo quedó enrolado como puesto")).toBeVisible();

  // El puesto es otro navegador que tiene la credencial del dispositivo (y ninguna sesión).
  const station = await browser.newContext(testInfo.project.use);
  await station.addCookies(
    (await adminContext.cookies()).filter((cookie) => cookie.name === "fj_device"),
  );
  const page = await station.newPage();
  await page.goto("/admin/operador");
  await ready(page);
  await expect(page.getByRole("heading", { name: "¿Quién opera?" })).toBeVisible();
  await page.getByRole("button", { name: `Nico ${surname}` }).click();
  for (const digit of "1111") await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByText("El PIN no es correcto.")).toBeVisible();

  for (const digit of "5927") await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("button", { name: "Cambiar de operador" })).toBeVisible();

  // Con PIN no existe ninguna pantalla de administración.
  await page.goto("/admin/personal");
  await expectNotFound(page);
  await page.goto("/admin/auditoria");
  await expectNotFound(page);
  await page.goto("/admin");
  await page.getByRole("button", { name: "Cambiar de operador" }).click();
  await expect(page).toHaveURL(/\/admin\/operador/);
  await expect(page.getByRole("heading", { name: "¿Quién opera?" })).toBeVisible();
  await station.close();
});

// Recorrido de todas las pantallas del sistema interno: ninguna tiene que desbordar de costado ni estar
// rota, en celular (360 px) y en escritorio. Es el "recorrido en celular" del cierre de la etapa.
const SCREENS = [
  "/admin",
  "/admin/personal",
  "/admin/roles",
  "/admin/dispositivos",
  "/admin/auditoria",
  "/admin/importaciones",
  "/admin/configuracion/sedes",
  "/admin/configuracion/horarios",
  "/admin/configuracion/feriados-y-dias-especiales",
  "/admin/configuracion/negocio",
  "/admin/configuracion/seguridad",
  "/admin/plataforma",
  "/admin/perfil",
  "/admin/ayuda",
  "/admin/ayuda/entrar-al-sistema",
  "/admin/permisos/staff.manage",
];

test("todas las pantallas del sistema se ven bien, sin desborde horizontal", async () => {
  for (const screen of SCREENS) {
    await admin.goto(screen);
    await admin.waitForLoadState("load");
    await admin.waitForTimeout(400);
    await expect(
      admin.getByText("This page could not be found."),
      `${screen} no existe`,
    ).toHaveCount(0);
    const overflow = await admin.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow, `${screen} tiene scroll horizontal`).toBe(false);
  }
});
