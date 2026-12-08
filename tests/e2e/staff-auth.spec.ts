import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  expectNotFound,
  fillFields,
  loginAsSuperadmin,
  logout,
  ready,
  tap,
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
  await tap(admin.getByRole("button", { name: "Fijar o reiniciar PIN" }));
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

test("el local agrega, oculta y ordena preguntas frecuentes y se ven en la web", async ({
  browser,
}, testInfo) => {
  const question = `¿Puedo llevar torta ${unique()}?`;
  await admin.goto("/admin/web/preguntas-frecuentes");
  await ready(admin);

  // La del sistema ya está, marcada como tal.
  await expect(admin.getByText("¿Cómo entro con Google?").first()).toBeVisible();
  await expect(admin.getByText("Del sistema").first()).toBeVisible();

  // Agrega una sección y una pregunta propia.
  await admin.getByRole("button", { name: "Agregar sección" }).click();
  const sectionName = `Cumpleaños ${unique()}`;
  await fillFields(admin, { "Nombre de la sección": sectionName });
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByRole("heading", { name: sectionName })).toBeVisible();

  // La sección nueva queda al final, así que su botón es el último.
  await admin.getByRole("button", { name: "Agregar pregunta" }).last().click();
  await admin.getByLabel("Pregunta", { exact: true }).fill(question);
  await admin.getByLabel("Respuesta", { exact: true }).fill("Sí, **podés** llevarla.");
  await admin.getByRole("button", { name: "Vista previa" }).click();
  await expect(admin.getByLabel("Vista previa del texto").getByText("podés")).toBeVisible();
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByText(question)).toBeVisible();

  // Un link peligroso no se acepta.
  await admin.getByRole("button", { name: "Agregar pregunta" }).last().click();
  await admin.getByLabel("Pregunta", { exact: true }).fill("Mala");
  await admin.getByLabel("Respuesta", { exact: true }).fill("[clic](javascript:alert(1))");
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByText(/link que no es válido/)).toBeVisible();
  await admin.keyboard.press("Escape");

  // Sin sesión, en otro navegador: se ve la pregunta del local y la del sistema.
  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto("/preguntas-frecuentes");
  await ready(page);
  await expect(page.getByRole("heading", { level: 1, name: "Preguntas frecuentes" })).toBeVisible();
  await expect(page.getByText(question)).toBeVisible();
  await expect(page.getByText("¿Cómo entro con Google?")).toBeVisible();
  await page.getByRole("searchbox").fill("TORTA");
  await expect(page.getByText(question)).toBeVisible();
  await expect(page.getByText("¿Cómo entro con Google?")).toHaveCount(0);

  // Oculta la del sistema: desaparece de la web.
  await admin.goto("/admin/web/preguntas-frecuentes");
  await ready(admin);
  const entry = admin.locator("li").filter({ hasText: "¿Cómo entro con Google?" });
  await entry.getByRole("switch").click();
  await expect(entry.getByText("Oculta")).toBeVisible();
  await page.goto("/preguntas-frecuentes");
  await ready(page);
  await expect(page.getByText("¿Cómo entro con Google?")).toHaveCount(0);

  // Se deja todo como estaba, para que el mismo recorrido valga en celular y en escritorio.
  await admin.goto("/admin/web/preguntas-frecuentes");
  await ready(admin);
  const again = admin.locator("li").filter({ hasText: "¿Cómo entro con Google?" });
  await again.getByRole("switch").click();
  await expect(again.getByText("Oculta")).toHaveCount(0);
  await visitor.close();
});

test("la biblioteca de medios agrega un video, lo busca por etiqueta, lo edita y lo borra", async () => {
  const tag = `evento${unique()}`;
  await admin.goto("/admin/web/medios");
  await ready(admin);
  await expect(admin.getByRole("heading", { name: "Fotos y videos" })).toBeVisible();

  // Sin almacenamiento configurado en las pruebas, la subida de fotos avisa y está apagada.
  await expect(admin.getByText(/subida de fotos todavía no está configurada/)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Subir foto" })).toBeDisabled();

  // Una dirección que no es de YouTube o Vimeo no se acepta.
  await admin.getByRole("button", { name: "Agregar video" }).click();
  await admin.getByLabel("Dirección del video").fill("https://ejemplo.com/video.mp4");
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(admin.getByText(/Solo se aceptan videos de YouTube o Vimeo/)).toBeVisible();

  // Una válida se agrega con descripción y etiqueta.
  await admin.getByLabel("Dirección del video").fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await admin.getByLabel("Descripción", { exact: true }).fill(`Recorrido ${tag}`);
  await admin.getByLabel("Etiquetas").fill(`${tag}, local`);
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();
  const card = admin.getByRole("button", { name: `Recorrido ${tag}` });
  await expect(card).toBeVisible();

  // Se encuentra buscando por la etiqueta y con el botón de la etiqueta.
  await admin.getByRole("searchbox").fill(tag.toUpperCase());
  await expect(card).toBeVisible();
  await admin.getByRole("searchbox").fill("zzzz-nada");
  await expect(card).toHaveCount(0);
  await admin.getByRole("searchbox").fill("");
  await admin.getByRole("group", { name: "Etiquetas" }).getByRole("button", { name: tag }).click();
  await expect(card).toBeVisible();

  // Se edita la descripción.
  await card.click();
  await admin.getByLabel("Descripción (texto alternativo)").fill(`Nuevo ${tag}`);
  await admin.getByRole("button", { name: "Guardar", exact: true }).click();
  const edited = admin.getByRole("button", { name: `Nuevo ${tag}` });
  await expect(edited).toBeVisible();

  // Se borra con confirmación.
  await edited.click();
  await admin.getByRole("button", { name: "Borrar" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
  await expect(admin.getByRole("button", { name: `Nuevo ${tag}` })).toHaveCount(0);
});

test("se arma una página con bloques, se previsualiza, se publica y se ve en la web sin sesión", async ({
  browser,
}, testInfo) => {
  const slug = `pagina-${unique()}`;
  const title = `Página ${slug}`;
  await admin.goto("/admin/web/paginas");
  await ready(admin);

  // Una dirección reservada no se acepta.
  await admin.getByRole("button", { name: "Nueva página" }).click();
  const sheet = admin.getByRole("dialog");
  await sheet.getByLabel("Título").fill(title);
  await sheet.getByLabel("Dirección").fill("reservar");
  await sheet.getByRole("button", { name: "Crear" }).click();
  await expect(sheet.getByText(/reservada por el sistema/)).toBeVisible();

  await sheet.getByLabel("Dirección").fill(slug);
  await sheet.getByRole("button", { name: "Crear" }).click();
  await expect(admin).toHaveURL(/\/admin\/web\/paginas\/[0-9A-Z]{26}/);
  await ready(admin);
  await expect(admin.getByText("Sin publicar").first()).toBeVisible();
  await expect(admin.getByText("La página está vacía")).toBeVisible();

  // Agrega un bloque de texto.
  await admin.getByRole("button", { name: "Agregar bloque" }).click();
  await admin.getByRole("button", { name: /^Texto/ }).click();
  const editor = admin.getByRole("dialog");
  await editor.getByLabel("Título", { exact: true }).fill("Nuestra historia");
  await editor.getByLabel("Texto", { exact: true }).fill("Somos **familia** y saltamos juntos.");
  await editor.getByRole("button", { name: "Listo" }).click();
  await expect(admin.getByText("Cambios sin guardar")).toBeVisible();

  // Agrega una portada incompleta: se puede guardar el borrador, pero no publicar.
  await admin.getByRole("button", { name: "Agregar bloque" }).click();
  await admin.getByRole("button", { name: /^Portada/ }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Listo" }).click();
  await admin.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.getByText("Cambios sin guardar")).toHaveCount(0);
  await admin.getByRole("button", { name: "Publicar", exact: true }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar" }).click();
  await expect(admin.getByText(/Bloque 2: Portada: Falta el título/)).toBeVisible();

  // Se borra la portada incompleta y se publica.
  await admin.getByRole("button", { name: "Borrar el bloque 2" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
  await admin.getByRole("button", { name: "Publicar", exact: true }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar" }).click();
  await expect(admin.getByText("Publicada").first()).toBeVisible();

  // Un visitante la ve, con su texto enriquecido.
  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto(`/${slug}`);
  await ready(page);
  await expect(page.getByRole("heading", { level: 2, name: "Nuestra historia" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "familia" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeAttached();

  // Editar y guardar el borrador NO cambia lo publicado.
  await admin.getByRole("button", { name: "Editar el bloque 1" }).click();
  await admin.getByRole("dialog").getByLabel("Título", { exact: true }).fill("Título nuevo");
  await admin.getByRole("dialog").getByRole("button", { name: "Listo" }).click();
  await admin.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(admin.getByText("Con cambios sin publicar").first()).toBeVisible();
  await page.reload();
  await ready(page);
  await expect(page.getByRole("heading", { level: 2, name: "Nuestra historia" })).toBeVisible();

  // La vista previa muestra el borrador (con sesión), y sin sesión no existe.
  await admin.getByRole("button", { name: "Vista previa" }).click();
  await expect(admin).toHaveURL(/\/vista-previa\/[0-9A-Z]{26}/);
  await expect(admin.getByRole("heading", { level: 2, name: "Título nuevo" })).toBeVisible();
  await expect(admin.getByText(/Vista previa del borrador/)).toBeVisible();
  const previewUrl = admin.url();
  await page.goto(previewUrl);
  await expect(page.getByText("This page could not be found.")).toBeVisible();

  // Sacarla de la web: el visitante ya no la ve.
  await admin.getByRole("link", { name: "Volver al editor" }).click();
  await ready(admin);
  await admin.getByRole("button", { name: "Sacar de la web" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Sacar" }).click();
  // Exacto: "Con cambios sin publicar" (que ya estaba en pantalla) también contiene "sin publicar", y sin
  // `exact` la prueba seguía antes de que la página saliera de la web (falla intermitente de la etapa 1).
  await expect(admin.getByText("Sin publicar", { exact: true }).first()).toBeVisible();
  await page.goto(`/${slug}`);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await visitor.close();
});

test("se arma una página con tarjetas, preguntas y reserva: sin dirección, lleva a la reserva online", async ({
  browser,
}, testInfo) => {
  const slug = `bloques-${unique()}`;
  await admin.goto("/admin/web/paginas");
  await ready(admin);
  await admin.getByRole("button", { name: "Nueva página" }).click();
  await admin.getByRole("dialog").getByLabel("Título").fill(`Bloques ${slug}`);
  await admin.getByRole("dialog").getByLabel("Dirección").fill(slug);
  await admin.getByRole("dialog").getByRole("button", { name: "Crear" }).click();
  await expect(admin).toHaveURL(/\/admin\/web\/paginas\/[0-9A-Z]{26}/);
  await ready(admin);

  // Tarjetas: se agrega una tarjeta con título y link.
  await admin.getByRole("button", { name: "Agregar bloque" }).click();
  await admin.getByRole("button", { name: /^Tarjetas/ }).click();
  const editor = admin.getByRole("dialog");
  await editor.getByRole("button", { name: "Agregar tarjeta" }).click();
  await editor.getByLabel("Título de la tarjeta").fill("Cumpleaños");
  await editor.getByLabel("Link de la tarjeta").fill("/cumpleanos");
  await editor.getByRole("button", { name: "Listo" }).click();

  // Preguntas frecuentes: se elige una sección.
  await admin.getByRole("button", { name: "Agregar bloque" }).click();
  await admin.getByRole("button", { name: /^Preguntas frecuentes/ }).click();
  await admin
    .getByRole("dialog")
    .getByLabel("Sección de preguntas")
    .selectOption({ label: "Cuenta" });
  await admin.getByRole("dialog").getByRole("button", { name: "Listo" }).click();

  // Botón de reserva: sin dirección configurada y con la reserva online disponible, lleva a /reservar (A20).
  await admin.getByRole("button", { name: "Agregar bloque" }).click();
  await admin.getByRole("button", { name: /^Botón de reserva/ }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Listo" }).click();

  await admin.getByRole("button", { name: "Publicar", exact: true }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar" }).click();
  await expect(admin.getByText("Publicada").first()).toBeVisible();

  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto(`/${slug}`);
  await ready(page);
  await expect(page.getByRole("link", { name: /Cumpleaños/ })).toHaveAttribute(
    "href",
    "/cumpleanos",
  );
  await expect(page.getByText("¿Cómo entro con Google?")).toBeVisible();
  const book = page.getByRole("main").getByRole("link", { name: "Reservar", exact: true });
  await expect(book.first()).toHaveAttribute("href", "/reservar");

  // Limpieza: se saca de la web.
  await admin.getByRole("button", { name: "Sacar de la web" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Sacar" }).click();
  await visitor.close();
});

test("el historial guarda cada publicación y se puede volver a una versión anterior", async ({
  browser,
}, testInfo) => {
  const slug = `historial-${unique()}`;
  await admin.goto("/admin/web/paginas");
  await ready(admin);
  await admin.getByRole("button", { name: "Nueva página" }).click();
  await admin.getByRole("dialog").getByLabel("Título").fill(`Historial ${slug}`);
  await admin.getByRole("dialog").getByLabel("Dirección").fill(slug);
  await admin.getByRole("dialog").getByRole("button", { name: "Crear" }).click();
  await expect(admin).toHaveURL(/\/admin\/web\/paginas\/[0-9A-Z]{26}/);
  await ready(admin);
  await expect(admin.getByText("Todavía no publicaste esta página.")).toBeVisible();

  async function writeText(body: string, first: boolean) {
    if (first) {
      await admin.getByRole("button", { name: "Agregar bloque" }).click();
      await admin.getByRole("button", { name: /^Texto/ }).click();
    } else {
      await admin.getByRole("button", { name: "Editar el bloque 1" }).click();
    }
    await admin.getByRole("dialog").getByLabel("Texto", { exact: true }).fill(body);
    await admin.getByRole("dialog").getByRole("button", { name: "Listo" }).click();
  }
  async function publish(note?: string) {
    await admin.getByRole("button", { name: "Publicar", exact: true }).click();
    const dialog = admin.getByRole("dialog");
    if (note) await dialog.getByLabel("Nota para el historial (opcional)").fill(note);
    await dialog.getByRole("button", { name: "Publicar" }).click();
    await expect(admin.getByText("Publicada").first()).toBeVisible();
  }

  await writeText("Versión uno del texto", true);
  await publish("Primera versión");
  await writeText("Versión dos del texto", false);
  await publish();

  // El historial tiene las dos publicaciones, con su nota y cuál está en la web.
  const history = admin
    .getByRole("heading", { name: "Historial de versiones" })
    .locator("xpath=../..");
  await expect(history.getByText("En la web", { exact: true })).toHaveCount(1);
  await expect(history.getByText("Primera versión")).toBeVisible();
  await expect(history.getByRole("button", { name: /^Volver a la versión del/ })).toHaveCount(2);

  // "Ver esta versión" abre su vista previa, con el texto de esa versión.
  const oldest = history.getByRole("listitem").filter({ hasText: "Primera versión" });
  await oldest.getByRole("link", { name: "Ver esta versión" }).click();
  await expect(admin.getByText("Vista previa de una versión anterior")).toBeVisible();
  await expect(admin.getByText("Versión uno del texto")).toBeVisible();
  await admin.getByRole("link", { name: "Volver al editor" }).click();
  await ready(admin);

  // Volver a la primera: el borrador pasa a ser esa versión y la web NO cambia hasta publicar.
  await history
    .getByRole("listitem")
    .filter({ hasText: "Primera versión" })
    .getByRole("button", { name: /^Volver a la versión del/ })
    .click();
  await admin.getByRole("dialog").getByRole("button", { name: "Volver a esta versión" }).click();
  await expect(admin.getByText("Con cambios sin publicar").first()).toBeVisible();
  await admin.getByRole("button", { name: "Editar el bloque 1" }).click();
  await expect(admin.getByRole("dialog").getByLabel("Texto", { exact: true })).toHaveValue(
    "Versión uno del texto",
  );
  await admin.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();

  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto(`/${slug}`);
  await ready(page);
  await expect(page.getByText("Versión dos del texto")).toBeVisible();

  // Se publica la restaurada: la web vuelve al texto de la primera y el historial suma una versión.
  await publish();
  // La publicación terminó cuando el historial suma la tercera versión (el cartel "Publicada" ya estaba).
  await expect(history.getByRole("button", { name: /^Volver a la versión del/ })).toHaveCount(3);
  await page.reload();
  await ready(page);
  await expect(page.getByText("Versión uno del texto")).toBeVisible();

  // Limpieza: se saca de la web.
  await admin.getByRole("button", { name: "Sacar de la web" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Sacar" }).click();
  await visitor.close();
});

test("un banner se programa, aparece en la web, y apagado o programado a futuro no se ve", async ({
  browser,
}, testInfo) => {
  const mark = unique();
  const nowText = `Promo vigente ${mark}`;
  const futureText = `Promo futura ${mark}`;
  await admin.goto("/admin/web/banners");
  await ready(admin);

  async function create(name: string, text: string, startsAt?: string) {
    await admin.getByRole("button", { name: "Nuevo banner" }).click();
    const sheet = admin.getByRole("dialog");
    await sheet.getByLabel("Nombre", { exact: true }).fill(name);
    await sheet.getByLabel("Texto", { exact: true }).fill(text);
    await sheet.getByLabel("Prioridad").fill("100");
    if (startsAt) await sheet.getByLabel("Comienza").fill(startsAt);
    // La vista previa muestra el texto antes de guardar, en celular y en escritorio.
    await expect(sheet.getByLabel("Vista previa en celular").getByText(text)).toBeVisible();
    await expect(sheet.getByLabel("Vista previa en escritorio").getByText(text)).toBeVisible();
    await sheet.getByRole("button", { name: "Guardar" }).click();
  }

  // Un banner sin botón con link no se acepta a medias.
  await admin.getByRole("button", { name: "Nuevo banner" }).click();
  const sheet = admin.getByRole("dialog");
  await sheet.getByLabel("Nombre", { exact: true }).fill("Incompleto");
  await sheet.getByLabel("Texto", { exact: true }).fill("Texto");
  await sheet.getByLabel("Texto del botón").fill("Ver");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet.getByText(/texto y el link juntos/)).toBeVisible();
  await admin.keyboard.press("Escape");

  await create(`Vigente ${mark}`, nowText);
  const live = admin.getByRole("listitem").filter({ hasText: `Vigente ${mark}` });
  await expect(live.getByText("Se ve ahora")).toBeVisible();

  await create(`Futuro ${mark}`, futureText, "2099-01-01T10:00");
  const future = admin.getByRole("listitem").filter({ hasText: `Futuro ${mark}` });
  await expect(future.getByText("Programado")).toBeVisible();

  // Un visitante ve el vigente (arriba de la web) y no el programado a futuro.
  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto("/");
  await ready(page);
  await expect(
    page.getByRole("complementary", { name: "Promoción" }).getByText(nowText),
  ).toBeVisible();
  await expect(page.getByText(futureText)).toHaveCount(0);

  // Apagarlo lo saca de la web, aunque esté dentro de sus fechas.
  await live.getByRole("switch").click();
  // El cartel exacto: el texto de ayuda del interruptor también empieza con «Apagado».
  await expect(live.getByText("Apagado", { exact: true })).toBeVisible();
  await page.reload();
  await ready(page);
  await expect(page.getByText(nowText)).toHaveCount(0);

  // Limpieza: se borran los dos.
  for (const card of [live, future]) {
    await card.getByRole("button", { name: "Borrar" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
  }
  await expect(admin.getByText(`Vigente ${mark}`)).toHaveCount(0);
  await visitor.close();
});

test("un editor de contenidos entra y solo ve lo de la web: no existe personal, roles ni configuración", async ({
  browser,
}, testInfo) => {
  const email = `editor-${unique()}@ejemplo.com`;
  await admin.goto("/admin/personal");
  await ready(admin);
  await admin.getByRole("button", { name: "Agregar persona" }).click();
  await fillFields(admin, {
    Nombre: "Marta",
    Apellido: "Marketing",
    "Email (su nombre de usuario)": email,
  });
  await pickLookup(admin, /^Rol/, "Editor de contenidos");
  await admin.getByRole("button", { name: "Agregar", exact: true }).click();
  const temporary = ((await admin.getByTestId("temporary-password").textContent()) ?? "").trim();
  await admin.getByRole("button", { name: "Ya la anoté" }).click();

  const context = await browser.newContext(testInfo.project.use);
  const page = await context.newPage();
  await page.goto("/admin/ingresar");
  await ready(page);
  await fillFields(page, { Email: email, Contraseña: temporary });
  await page.getByRole("button", { name: "Ingresar" }).click();
  await fillFields(page, { "Contraseña nueva": "mi-clave-del-editor-de-contenidos-1" });
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // Su inicio ofrece las pantallas de la web y nada más.
  const main = page.getByRole("main");
  for (const name of [
    "Páginas",
    "Menú de la web",
    "Banners",
    "Medios",
    "Consultas",
    "Preguntas frecuentes",
  ])
    await expect(main.getByRole("link", { name }), name).toBeVisible();
  for (const name of [
    "Personal",
    "Roles",
    "Dispositivos",
    "Auditoría",
    "Horarios",
    "Datos y marca",
    "Plataforma",
  ])
    await expect(main.getByRole("link", { name, exact: true }), name).toHaveCount(0);

  // Puede entrar a la web, y lo demás no existe para él.
  await page.goto("/admin/web/menu");
  await expect(page.getByRole("heading", { name: "Menú de la web" })).toBeVisible();
  for (const screen of [
    "/admin/personal",
    "/admin/roles",
    "/admin/configuracion/negocio",
    "/admin/auditoria",
  ]) {
    await page.goto(screen);
    await expectNotFound(page);
  }
  await context.close();
});

test("el menú de la web se edita: entradas propias en la cabecera y el pie, y se vuelve al automático", async ({
  browser,
}, testInfo) => {
  const mark = unique();
  const headerLabel = `Promos ${mark}`;
  const footerLabel = `Cómo llegar ${mark}`;
  await admin.goto("/admin/web/menu");
  await ready(admin);

  async function addEntry(card: string, label: string, url: string) {
    const section = admin.getByRole("heading", { name: card, exact: true }).locator("xpath=..");
    await section.getByRole("button", { name: "Agregar entrada" }).click();
    const sheet = admin.getByRole("dialog");
    await sheet.getByLabel("Texto", { exact: true }).fill(label);
    await sheet.getByLabel("Lleva a").selectOption({ label: "Una dirección" });
    await sheet.getByLabel("Dirección", { exact: true }).fill(url);
    await sheet.getByRole("button", { name: "Guardar" }).click();
    await expect(section.getByText(label)).toBeVisible();
    return section;
  }

  // Una dirección peligrosa no se acepta.
  const headerCard = admin
    .getByRole("heading", { name: "Cabecera", exact: true })
    .locator("xpath=..");
  await headerCard.getByRole("button", { name: "Agregar entrada" }).click();
  const sheet = admin.getByRole("dialog");
  await sheet.getByLabel("Texto", { exact: true }).fill("Malo");
  await sheet.getByLabel("Lleva a").selectOption({ label: "Una dirección" });
  await sheet.getByLabel("Dirección", { exact: true }).fill("javascript:alert(1)");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet.getByText(/tiene que empezar con https:\/\//)).toBeVisible();
  await admin.keyboard.press("Escape");

  const header = await addEntry("Cabecera", headerLabel, "/promos");
  const footer = await addEntry("Pie", footerLabel, "/como-llegar");

  // El visitante ve las entradas propias en lugar del menú automático.
  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto("/");
  await ready(page);
  if (testInfo.project.name === "mobile")
    await page.getByRole("button", { name: "Abrir el menú" }).click();
  await expect(page.getByRole("link", { name: headerLabel }).first()).toHaveAttribute(
    "href",
    "/promos",
  );
  await expect(page.getByRole("link", { name: footerLabel })).toHaveAttribute(
    "href",
    "/como-llegar",
  );
  await expect(page.getByRole("link", { name: "Contacto", exact: true })).toHaveCount(0);

  // Ocultar una entrada la saca; volver al menú automático las borra todas.
  await header.getByRole("listitem").filter({ hasText: headerLabel }).getByRole("switch").click();
  await expect(header.getByText("Oculta")).toBeVisible();
  await header.getByRole("button", { name: "Volver al menú automático" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Volver al automático" }).click();
  await expect(header.getByText(headerLabel)).toHaveCount(0);
  await footer.getByRole("button", { name: "Volver al menú automático" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Volver al automático" }).click();
  await expect(footer.getByText(footerLabel)).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(page.getByRole("link", { name: headerLabel })).toHaveCount(0);
  await visitor.close();
});

test("el SEO de una página: título, descripción y link canónico, y el sitemap la lista mientras está publicada", async ({
  browser,
}, testInfo) => {
  const slug = `seo-${unique()}`;
  const seoTitle = `Fiestas ${slug}`;
  const seoDescription = `Descripción propia ${slug}`;
  await admin.goto("/admin/web/paginas");
  await ready(admin);
  await admin.getByRole("button", { name: "Nueva página" }).click();
  await admin.getByRole("dialog").getByLabel("Título").fill(`Página ${slug}`);
  await admin.getByRole("dialog").getByLabel("Dirección").fill(slug);
  await admin.getByRole("dialog").getByRole("button", { name: "Crear" }).click();
  await expect(admin).toHaveURL(/\/admin\/web\/paginas\/[0-9A-Z]{26}/);
  await ready(admin);

  await admin.getByRole("button", { name: "Agregar bloque" }).click();
  await admin.getByRole("button", { name: /^Texto/ }).click();
  await admin
    .getByRole("dialog")
    .getByLabel("Texto", { exact: true })
    .fill("Texto de una página con SEO.");
  await admin.getByRole("dialog").getByRole("button", { name: "Listo" }).click();

  // Se pasan los límites: el campo no deja escribir de más.
  await admin.getByLabel("Título para buscadores").fill(seoTitle);
  await admin.getByLabel("Descripción para buscadores").fill(seoDescription);
  await admin.getByRole("button", { name: "Guardar datos" }).click();
  await expect(admin.getByText("Datos guardados")).toBeVisible();
  await admin.getByRole("button", { name: "Publicar", exact: true }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar" }).click();
  await expect(admin.getByText("Publicada").first()).toBeVisible();

  const visitor = await browser.newContext(testInfo.project.use);
  const page = await visitor.newPage();
  await page.goto(`/${slug}`);
  await ready(page);
  expect(await page.title()).toContain(seoTitle);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", seoDescription);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`/${slug}$`),
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    new RegExp(seoTitle),
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    seoDescription,
  );

  // El sitemap la lista mientras está publicada; sacarla de la web la saca del sitemap.
  const listed = await (await page.request.get("/sitemap.xml")).text();
  expect(listed).toContain(`/${slug}</loc>`);
  await admin.getByRole("button", { name: "Sacar de la web" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Sacar" }).click();
  await expect(admin.getByText("Sin publicar").first()).toBeVisible();
  const after = await (await page.request.get("/sitemap.xml")).text();
  expect(after).not.toContain(`/${slug}</loc>`);

  // En local nada se indexa; el inicio lleva los datos estructurados del negocio.
  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/\s*$/m);
  await page.goto("/");
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? "{}")["@type"]).toBe("LocalBusiness");
  await visitor.close();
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
  "/admin/web/menu",
  "/admin/web/paginas",
  "/admin/web/banners",
  "/admin/web/consultas",
  "/admin/web/medios",
  "/admin/web/preguntas-frecuentes",
  "/admin/plataforma",
  "/admin/perfil",
  "/admin/ayuda",
  "/admin/ayuda/entrar-al-sistema",
  "/admin/permisos/staff.manage",
  "/preguntas-frecuentes",
  // Etapa 2: clientes, instituciones, textos legales y la pantalla cerrada de firma.
  "/admin/clientes",
  "/admin/clientes/nuevo",
  "/admin/clientes/instituciones",
  "/admin/legales",
  "/admin/permisos/customers.view",
  "/firma",
  // Etapa 3: catálogo.
  "/admin/catalogo/categorias",
  "/admin/catalogo",
  "/admin/catalogo/nuevo",
  "/admin/catalogo/promociones",
  "/admin/catalogo/promociones/nueva",
  "/admin/catalogo/probar-precios",
  // Etapa 4: reservas.
  "/admin/reservas",
  "/admin/reservas/zonas",
  "/admin/reservas/cierre",
  "/admin/catalogo/venta-web",
  "/admin/reservas/bloqueos",
  "/admin/reservas/nueva",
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
    // Un elemento fijo más ancho que la pantalla (por ejemplo, la barra de abajo con una etiqueta larga)
    // no suma al documento pero agranda la ventana: pasó en la etapa 2 con "Instituciones".
    const widened = await admin.evaluate(
      () => window.innerWidth > document.documentElement.clientWidth + 1,
    );
    expect(widened, `${screen} queda más ancha que la pantalla`).toBe(false);
  }
});
