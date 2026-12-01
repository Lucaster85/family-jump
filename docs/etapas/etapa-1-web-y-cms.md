# Etapa 1: diseño, web pública y gestor de contenidos. Plan de ejecución

> **Plan aprobado por el usuario y ejecutado** (escrito y aprobado el 2026-11-30; ejecutado entre el 2026-11-30 y el 2026-12-01). La regla del proyecto es que sin plan de ejecución revisado Sonnet no decide nada por su cuenta (`10`, sección 1.c). Baja a detalle las 9 tareas de la etapa 1 de `10-plan-por-etapas.md` y sigue el formato de `etapa-0-base.md`.
>
> Lo que viene de decisiones del usuario está en `08`, `11`, `14` (sección 7), `17` (sección 3) y se referencia acá. **Todo lo que este plan define por primera vez está en la sección 2 como propuesta de Claude, sin confirmar.** Hay **cuatro puntos que cambian el alcance o contradicen un documento** (2.3): conviene mirarlos primero.

## 1. Reglas para quien ejecuta

Valen las de `etapa-0-base.md`, sección 1 (leer antes de empezar, un paso por ejecución, no decidir nada por cuenta propia, pruebas en la misma ejecución, cambios de base solo por migración, código en inglés e interfaz en español, sin secretos, nada propio de un cliente, un solo componente para cada cosa, resumen al cerrar cada paso). Además:

1. **Leer antes de empezar:** `CLAUDE.md`, este documento, `08` completo, `11` completo, `14` secciones 4 y 7, `17` sección 3, `15` secciones 1 a 4, y de `09` la sección 10.
2. **Lo que ya existe y se reutiliza** (no se vuelve a construir): configuración de negocio (nombre, logo, colores, contacto, redes: P17), almacenamiento público y privado con variantes de imagen (`src/core/storage`, P11), cola de tareas (P6), `defineAction`, `authorize`, auditoría, centro de ayuda interno, componentes de `src/ui`, ingreso del cliente (P9) y el marco `CustomerFrame`.
3. **Si falta un componente de `src/ui`, se mejora o se crea ahí**; una pantalla nunca arma el suyo.
4. **Mobile first sin excepciones:** cada pantalla se construye para 360 px y se prueba así antes de mirar escritorio.

## 2. Decisiones de este plan

### 2.1. Ya decididas por el usuario (fuentes)

| # | Decisión | Dónde |
|---|---|---|
| U1 | El cliente edita banners, fotos, videos y textos con **total autonomía**, dentro de un diseño que no se puede romper | `08`, sección 1 y 2 |
| U2 | **CMS propio integrado**, bloques tipados, versiones, borrador, vista previa y publicar | `08`, sección 4 |
| U3 | Estética y estructura tomadas de Altitude Belgrano, **adaptadas a la marca del cliente**, sin copiar textos ni imágenes | `11` |
| U4 | Preguntas frecuentes con **dos fuentes** (nuestras en el código, del local en la base); el local ordena todas y puede ocultar las nuestras | `17`, sección 3.1 |
| U5 | Alcance flexible: **primero diseño, tema y preguntas frecuentes**; el CMS puede ir al final de la entrega 1 | `10`, sección 5.3 |

### 2.2. Propuestas de Claude, a confirmar

| # | Propuesta | Por qué |
|---|---|---|
| W1 | **Texto enriquecido = Markdown acotado.** Se guarda como texto Markdown y se dibuja con `react-markdown` (ya está en el proyecto), permitiendo solo: párrafos, negrita, cursiva, listas, saltos de línea y links (`https:`, `mailto:`, `tel:` y direcciones internas; nunca `javascript:`). El editor es un campo de texto con una barra de tres botones (negrita, lista, link) y vista previa. **Nunca se guarda ni se dibuja HTML.** Sin editor WYSIWYG ni librería nueva | Cierra la herramienta que `02`, 5.c dejó abierta. Es lo más simple de usar, lo más difícil de romper y lo más seguro (`14`, sección 7) |
| W2 | **Videos: solo enlazados de YouTube o Vimeo, por identificador.** No se suben archivos de video en esta etapa | `08`, sección 3 lo dejó "a definir". Subir video exige compresión y transmisión que no justifican el costo ahora |
| W3 | **Recorte de imágenes** con `react-easy-crop` en el navegador, con las proporciones que pide cada bloque; el servidor vuelve a codificar con `sharp` (P11) | Herramienta nueva, la única de la etapa |
| W4 | **Carpetas de medios = etiquetas simples** (texto libre), no un árbol | El cliente las usa para encontrar, no para organizar |
| W5 | **Identidad visual neutra y configurable** hasta que el cliente entregue su material: el tema público usa los colores y el logo de la configuración de negocio (ya editables). Se diseña la estructura de Altitude con un recurso gráfico propio y sobrio. Cuando llegue el material, solo cambian los valores (colores, logo, tipografía), no el código | `design-references/web/` está vacía y no hay material del cliente (`18`, sección 1) |
| W6 | **Rutas reservadas:** una página del CMS no puede usar los slugs `admin`, `api`, `cuenta`, `ingresar`, `crear-cuenta`, `reservar`, `ayuda` ni los que cree otro módulo; la lista vive en `src/core/api-routes.ts` junto a las demás | Evitar que el CMS pise una ruta del sistema |
| W7 | **Permisos nuevos:** `web.manage` (páginas, banners, menú), `media.manage` (biblioteca) y `faq.manage` (preguntas frecuentes), **no usables en un puesto con PIN** (D4 de la etapa 0). Admin los tiene por defecto; nuevo **rol de sistema "Editor de contenidos"** (nivel por debajo del encargado) con los tres | Tarea 1.8 y `15` |
| W8 | **Formulario de consulta:** guarda el mensaje en una tabla (`contact_inquiries`) y se ve en una bandeja del sistema interno; **no depende del email**. El captcha es **Cloudflare Turnstile** detrás de una interfaz `CaptchaProvider`; sin claves cargadas el formulario **no se muestra** (se ve el teléfono y WhatsApp). Necesita cuenta de Turnstile del usuario | U6 de la etapa 0 (sin email) y `14`, sección 7 |

### 2.3. Cuatro puntos que cambian algo y hay que mirar primero

1. **"Páginas pre-renderizadas" no es compatible con lo que construimos.** `08` y `09` piden páginas pre-renderizadas que se regeneran al publicar, al cambiar un precio y por tiempo. Pero en la etapa 0 la política de seguridad de contenido usa un `nonce` por pedido, que obliga a que **toda página se genere en cada pedido** (por eso se apagó Cache Components). **Propuesta (W9):** las páginas públicas se **renderizan en el servidor en cada pedido** (buen SEO, el buscador recibe el HTML completo) pero **leen el contenido publicado desde una caché en memoria** con vencimiento corto (30 s) que se **vacía al publicar**, al cambiar un banner programado y al cambiar un precio o una promo. Es igual de rápido para el cliente y respeta la seguridad. La alternativa, páginas realmente estáticas, exige quitar el `nonce` en la web pública y debilitar su política de seguridad: **no se recomienda**.
2. **El bloque "packs y precios desde el catálogo" no se puede construir en esta etapa**, porque el catálogo es de la etapa 3. En la etapa 1 se construyen **todos los demás bloques**; ese bloque y el de promociones quedan para cuando exista el catálogo (se anota en la etapa 3). Mientras tanto la portada tiene botones de reserva y tarjetas editables a mano, sin precios.
3. **El botón "Reservar" no tiene a dónde ir** hasta la etapa 4. Se agrega la configuración `web.bookingUrl` (vacía por defecto): con valor, el botón aparece en la cabecera, la portada y el pie; sin valor, se oculta solo. Así la web se puede publicar antes que las reservas sin botones muertos.
4. **El diseño (1.1) depende del cliente.** Sin su material no se puede cerrar la identidad. Por la propuesta W5 la etapa avanza igual y el diseño final es un cambio de configuración, pero **las maquetas de reserva, cumpleaños y cuenta** (parte de 1.1) quedan para cuando exista el flujo de cada una (etapas 2 y 4): en esta etapa se hacen las del inicio y las de las páginas de contenido.

### 2.4. Cuentas y accesos que tiene que crear el usuario

| Para qué paso | Hace falta |
|---|---|
| W7 (formulario de consulta) | Cuenta de **Cloudflare Turnstile** con sus dos claves (la pública va a la configuración, la secreta a `TURNSTILE_SECRET_KEY`). **Si no está, ese formulario queda apagado y no frena nada** |
| W5 (diseño final, cuando llegue) | Logo, colores, tipografía y fotos del cliente. Autorización de uso de imagen de menores (`08`, sección 4) |
| W1 a W8 | Nada más: usan R2, la base y la cola que ya existen |

## 3. Orden de ejecución

El orden prioriza lo que necesita la reserva web y deja el CMS completo al final (`10`, sección 5.3). Cada fila es **una rama y un commit**.

| Paso | Tarea | Qué | Tamaño |
|---|---|---|---|
| W1 | 1.1 + 1.2 | Tema de la web pública: identidad desde la configuración, cabecera, pie, menú, botón de WhatsApp, botón de reserva condicionado. Reemplaza el "sistema en construcción" del inicio | L |
| W2 | 1.9 | Preguntas frecuentes públicas: secciones, preguntas nuestras y del local, buscador, pantalla de edición | M |
| W3 | 1.6 | Biblioteca de medios: subida, recorte, variantes, texto alternativo, etiquetas y videos enlazados | L |
| W4 | 1.3 (parte 1) | Páginas y versiones: tablas, editor de bloques, bloques de texto, imagen y portada, vista previa, publicar | XL (con W5) |
| W5 | 1.4 | Resto de los bloques: galería, atracciones, tarjetas, cumpleaños y eventos, preguntas frecuentes, contacto y mapa, botón de reserva, formulario de consulta | L |
| W6 | 1.3 (parte 2) | Historial de versiones y volver atrás | — |
| W7 | 1.5 | Banners programados | M |
| W8 | 1.8 | Rol de editor de contenidos y menú editable | S |
| W9 | 1.7 | SEO, sitemap, datos estructurados y caché de contenido con vaciado | M |
| W10 | Cierre | Revisión de seguridad de la etapa, suite completa, recorrido en celular y calibración | — |

## 4. Plan de cada paso

### W1. Tema de la web pública (1.1 + 1.2)

- **Alcance:** marco de la web pública (`PublicFrame`) y página de inicio provisoria, sin CMS todavía. **Afuera:** páginas editables, banners, medios.
- **Carpetas:** `src/ui/frames/public-frame.tsx`, `src/ui/public/` (cabecera, pie, botón flotante de WhatsApp, `PillButton`, `SectionBand`), `src/app/(public)/layout.tsx` y `page.tsx`.
- **Configuración nueva** (registro de ajustes, P7): `web.bookingUrl` (texto, vacío), `web.whatsappFloating` (booleano, verdadero), `web.footerNote` (texto corto, opcional). Se editan en **Configuración → Datos y marca**.
- **Diseño:** estructura de `11`, sección 1, con la paleta y el logo de la configuración: cabecera fija (logo a la izquierda, menú a la derecha, "Reservar" como píldora), franja de color debajo de la portada, pie de color sólido con cuatro bloques (quiénes somos, dirección con "cómo llegar", horarios desde `business_hours`, botones en píldora), botón flotante de WhatsApp con el número de la configuración, menú de celular a pantalla completa. **Recurso gráfico propio:** una línea curva o franja suave hecha con CSS/SVG simple, sin imágenes de terceros.
- **Menú:** en este paso es fijo (Inicio, Preguntas frecuentes, Contacto); W8 lo vuelve editable.
- **Aceptación:** `/` muestra cabecera, portada con el nombre y los datos del negocio, franja y pie; sin `web.bookingUrl` no hay botón de reservar; con él, aparece en los tres lugares; a 360 px no hay desborde; los textos legibles con contraste suficiente aunque el cliente cambie los colores (reusa `readableOn`).
- **Pruebas:** unitarias de los componentes (con y sin reserva, con y sin WhatsApp); integración del ajuste; e2e a 360 px y escritorio de que `/` carga y los enlaces del menú existen.
- **Ayuda:** actualizar "Datos y marca del negocio" con los tres ajustes nuevos.

### W2. Preguntas frecuentes públicas (1.9)

- **Tablas** (`src/core/db/schema/web.ts`, migración nueva; todas con `auditColumns()`, ULID):
  - `faq_sections`: `name` varchar(120), `sort_order` int, `visible` boolean.
  - `faq_items`: `faq_section_id` char(26) fk, `system_key` varchar(80) null (único cuando no es nulo), `question` varchar(300) null, `answer` text null (Markdown acotado, solo las del local), `sort_order` int, `visible` boolean.
- **Preguntas nuestras:** `src/content/faq/<seccion>.ts` con `key`, `section`, `question`, `answer` (Markdown con `{{valor}}` que se rellena desde la configuración) y `module` (si el módulo está apagado, no aparece). Una prueba verifica que cada `system_key` en la base existe en el código y que los marcadores usan valores que existen. Se cargan las de `17`, sección 3.3 (P9) y las de "Cuenta".
- **Sincronización:** al abrir la pantalla de edición y al servir la página, las preguntas nuestras que no tienen fila se agregan **al final de su sección** (`17`, sección 3.1).
- **Acciones** (`faq.manage`): crear, editar, borrar y ordenar secciones y preguntas del local; ocultar o mostrar las nuestras; reordenar todas (arriba/abajo, sin arrastrar). Texto de las del local validado con el mismo esquema Markdown de W1.
- **Página pública `/preguntas-frecuentes`:** buscador (ignora mayúsculas y acentos, reusa la lógica de P16), secciones plegables, celular primero, datos estructurados `FAQPage` en JSON-LD.
- **Pantalla interna `/admin/web/preguntas-frecuentes`:** lista por sección con subir/bajar, ocultar y editar. Menú: grupo **Web**.
- **Aceptación:** una pregunta oculta no se ve en la web; una pregunta nuestra nueva aparece al final de su sección; el orden mezclado se respeta; el buscador encuentra "reprogramar" en "Reprogramar o cancelar".
- **Pruebas:** unitarias (marcadores, filtro de módulo, orden); integración (sincronización, permisos, que un texto con `<script>` o `javascript:` no pasa); e2e (editar y ver el cambio en la web).
- **Ayuda:** tema "Preguntas frecuentes de la web".

### W3. Biblioteca de medios (1.6)

- **Tabla `media_assets`:** `storage_key`, `kind` ('image' | 'video_embed'), `mime`, `size_bytes`, `width`, `height`, `variants` (json: tamaños generados), `external_provider` ('youtube' | 'vimeo' | null), `external_id`, `alt_text` varchar(300), `tags` json (arreglo de textos). Archivos en el almacenamiento **público** con las variantes de P11.
- **Acciones** (`media.manage`): subir (tipo por contenido, 10 MB, sin SVG, ya resuelto en P11), recortar (recibe la imagen recortada; el servidor la re-codifica), editar texto alternativo y etiquetas, borrar (**solo si ningún bloque ni banner la usa**; el chequeo mira las versiones publicadas y los borradores), agregar video enlazado (se extrae el identificador de la URL con una lista cerrada de formatos; se rechaza todo lo demás).
- **Pantalla `/admin/web/medios`:** grilla de miniaturas, buscador por etiqueta o texto alternativo, subir, detalle. **Selector de medios** reutilizable en `src/ui` (un solo componente para elegir una imagen en cualquier bloque o banner), con recorte a la proporción pedida.
- **Aceptación:** subir una foto genera sus variantes; elegir una proporción la recorta bien; un video de YouTube se guarda por identificador y un enlace cualquiera se rechaza; no se puede borrar un medio en uso.
- **Pruebas:** unitarias del extractor de identificadores (incluye URLs largas, con tiempo, `youtu.be`, y entradas hostiles); integración de subida, borrado en uso y permisos; e2e de subir y elegir.
- **Ayuda:** tema "Subir fotos y videos".

### W4 y W5. Páginas, versiones y bloques (1.3 parte 1 y 1.4)

- **Tablas:** `pages` (`slug` único, `title`, `is_home`, `status`, `seo_title`, `seo_description`, `seo_image_id`, `published_version_id`) y `page_versions` (`page_id`, `blocks` json, `note`, `published_at`). Como en `09`, sección 10.
- **Bloques tipados** en `src/core/web/blocks/`: cada tipo es un esquema Zod con `type`, `schemaVersion` y sus campos con **límites de caracteres** donde el diseño lo necesita; un registro único los lista con su nombre, ícono y valores por defecto. Tipos de esta etapa: portada (imagen o video enlazado), texto, imagen, grilla de tarjetas (accesos), grilla de atracciones, galería, cumpleaños y eventos (texto + imagen + botón, **sin precios**: los precios llegan con el catálogo), preguntas frecuentes (lee W2, por sección), contacto y mapa (datos de la configuración; el mapa es un enlace "cómo llegar", **sin iframe**), botón de reserva, formulario de consulta (W8). Quedan para la etapa 3: packs y precios, promociones.
- **Editor `/admin/web/paginas/[id]`:** lista de bloques con agregar, mover, ocultar, duplicar y borrar; cada bloque se edita en un panel con sus campos y su vista previa; **vista previa de la página completa** en celular y escritorio, solo con sesión; **Guardar borrador** (crea una versión) y **Publicar** (apunta `published_version_id` y vacía la caché de W9).
- **Páginas públicas:** ruta `src/app/(public)/[...slug]/page.tsx`; la que tiene `is_home` se sirve en `/`. Slug validado (minúsculas, números y guiones) contra la lista reservada de W6. Un bloque que referencia algo borrado (medio, pregunta) se omite sin romper la página.
- **Versiones (W6):** historial con fecha, autor y nota; **restaurar** crea una versión nueva copiando la elegida (nunca se edita ni se borra una versión). Cada bloque guarda su `schemaVersion`; una función `migrateBlock` lleva los bloques viejos al esquema actual al abrirlos.
- **Aceptación:** crear una página con tres bloques, previsualizarla, publicarla y verla en su dirección; editar sin publicar no cambia lo público; restaurar una versión anterior funciona; un bloque con un campo demasiado largo no se guarda; el texto con HTML se muestra como texto.
- **Pruebas:** unitarias de cada esquema de bloque y de `migrateBlock`; integración de publicar, restaurar y permisos, y de que la vista previa exige sesión; e2e a 360 px de armar y publicar una página.
- **Ayuda:** temas "Crear y publicar una página", "Bloques disponibles" y "Volver a una versión anterior".

> **Anotaciones al ejecutar W4 (2026-11-30):**
>
> - `pages` suma la columna **`draft_version_id`** (el borrador es una versión sin `published_at` apuntada desde la página). Evita depender de ordenar por fecha de creación. Una versión publicada **nunca se edita**; el borrador se actualiza en el lugar hasta publicar.
> - La **vista previa** vive en `/vista-previa/[id]` (dentro del marco público, solo con sesión y permiso, sin indexar) y no dentro de `/admin`, para verse con el diseño real. Se muestra al ancho del dispositivo de quien mira: para ver el celular, se abre desde el celular. `vista-previa` queda en las direcciones reservadas.
> - Permiso **`web.manage`** (páginas) con módulo `cms`; `media.manage` y `faq.manage` ya existían. El rol "Editor de contenidos" de W8 recibirá los tres.
> - Se agrega **`frame-src`** a la política de contenido, limitada a `www.youtube-nocookie.com` y `player.vimeo.com`, para los videos de la portada.
> - Bloques de W4: **portada, texto e imagen**. Cada tipo tiene un esquema de borrador (límites y links seguros) y uno de publicación (obligatorios). Los demás bloques son de W5.
> - El tema de ayuda de bloques quedó **dentro de "Crear y publicar una página"**; "Volver a una versión anterior" llega con W6.
> - Ya existe una portada provisoria en `/`: si hay una página con "Es la página de inicio" publicada, la reemplaza.
> - Pendiente para W9: la caché de contenido publicado debe vaciarse al publicar, despublicar, cambiar la página de inicio y borrar.

> **Anotaciones al ejecutar W6 (2026-11-30):**
>
> - El historial lista las **versiones publicadas** (hasta 50, la más nueva primero) con quién las publicó, la nota y cuál está en la web; el borrador no figura.
> - **Volver a una versión** copia sus bloques al **borrador** (reemplaza el que había, con aviso) y no toca la web: hay que publicar. Se llevan al esquema actual (`migrateBlock`), se sacan los bloques de un tipo que ya no existe y las referencias a medios borrados.
> - Al **publicar** se puede dejar una **nota**; sin nota nueva se conserva la del borrador (por ejemplo, «Restaurada de la versión del…»).
> - **«Ver esta versión»** abre `/vista-previa/[id]?version=…`, solo con sesión y permiso.
> - El tema de ayuda es «Volver a una versión anterior» (sin pantalla propia: se abre desde «Crear y publicar una página»).

### W7. Banners programados (1.5)

- **Tabla `banners`:** como `09`: `title`, `image_desktop_id`, `image_mobile_id`, `text` (límite corto), `button_text`, `button_target` (dirección interna o `https:`), `placement` ('home_top' | 'site_top'), `starts_at`, `ends_at` (UTC), `priority`, `active`.
- **Regla:** se muestra el activo y vigente de **mayor prioridad** por ubicación; fuera de su ventana desaparece solo (la caché de W9 vence en el instante de inicio o fin).
- **Pantalla `/admin/web/banners`:** lista con estado (programado, vigente, vencido), vista previa en celular y escritorio, fechas en la zona horaria del negocio.
- **Aceptación:** un banner con ventana futura no se ve; uno vencido deja de verse sin intervención; la prioridad resuelve el empate.
- **Pruebas:** unitarias de la selección (con reloj simulado); integración de permisos y de que `button_target` rechaza `javascript:`; e2e de cargar y ver.
- **Ayuda:** tema "Banners promocionales".

> **Anotaciones al ejecutar W7 (2026-11-30):**
>
> - Tabla `banners` (migración 0017). Dos ubicaciones: **arriba de todas las páginas** (`site_top`, dentro del marco público) y **arriba del inicio** (`home_top`).
> - Las fechas se escriben en la **hora del negocio** (la zona de la primera sede activa; si no hay, Argentina) y se guardan en UTC. Se agregan `fromLocalInput` y `toLocalInput` a `src/core/dates.ts`.
> - Se muestra **un banner por ubicación**: el vigente de mayor prioridad (0 a 100); en un empate, el que empezó más tarde. Fuera de su ventana desaparece solo, **sin intervención y sin tarea programada**, porque hoy la web se arma en cada pedido.
> - Si falta una de las dos fotos (escritorio o celular), se usa la otra en los dos tamaños. Un banner puede ser solo texto (franja del color de la marca).
> - Una foto usada por un banner, esté o no activo, **no se borra** de la biblioteca (`bannerMediaUsage`).
> - Pendiente para W9: la caché de contenido tiene que vencer en el próximo cambio de banners; `nextBannerChange` calcula ese instante.

### W8. Editor de contenidos y menú (1.8)

- **Migración** que agrega el rol de sistema "Editor de contenidos" (ULID fijo) con `web.manage`, `media.manage` y `faq.manage`, y los permisos nuevos al catálogo; el admin los recibe por defecto (mecanismo de `permission_defaults_applied`).
- **Tabla `navigation_items`:** `location` ('header' | 'footer'), `label`, `target` (página del CMS por id, o dirección interna, o `https:`), `sort_order`, `visible`. Pantalla `/admin/web/menu` con subir y bajar. Reemplaza el menú fijo de W1.
- **Aceptación:** un usuario con el rol Editor ve **solo** el grupo Web y su perfil; no ve personal, roles ni configuración; un cambio de orden del menú se ve en la web.
- **Pruebas:** integración de permisos y de que el rol no puede dar permisos; unitaria del menú; e2e con un usuario Editor.
- **Ayuda:** actualizar "Roles: qué puede hacer cada uno" con el nuevo rol; tema "Editar el menú".

> **Anotaciones al ejecutar W8 (2026-11-30):**
>
> - El rol **«Editor de contenidos»** (`content_editor`, nivel 30) **ya existía** desde la migración de la etapa 0, como rol común (no de sistema). No se creó otro: recibe `web.manage`, `media.manage` y `faq.manage` por defecto (se sumó a `defaultRoles` de los tres permisos para las instalaciones nuevas) y la migración `0018` se los da en las instalaciones que ya existen, porque los permisos por defecto se asignan una sola vez. No ve personal, roles, dispositivos, auditoría ni configuración.
> - Como **Consultas** usa `web.manage`, el editor también las ve (tienen datos de contacto de visitantes). Se avisa en la ayuda de roles.
> - Tabla `navigation_items` (migración `0019`): cada entrada lleva a **una página** (`page_id`) **o a una dirección** (`url`). Hasta 8 por ubicación (**cabecera** y **pie**).
> - **Sin entradas, la web usa su menú automático** (Inicio, Preguntas frecuentes si el módulo está prendido, Contacto). Con entradas, manda lo del local; «Empezar con el menú automático» las carga para editarlas y «Volver al menú automático» las borra.
> - Una entrada a una página **sin publicar** no se muestra (y se marca en la pantalla); al publicar, aparece sola. Borrar una página borra sus entradas. Con el módulo de la web apagado, la web ignora el menú propio.
> - El menú del pie se dibuja como una lista de enlaces dentro del cuarto bloque del pie.
> - Pendiente para W9: la caché de contenido tiene que vaciarse al cambiar el menú.

### W9. SEO, sitemap y caché (1.7)

- **Por página:** `seo_title`, `seo_description` e imagen para compartir (`generateMetadata`); si faltan, sale del título y de la configuración del negocio.
- **`/sitemap.xml` y `/robots.txt`** generados desde las páginas publicadas y visibles; `robots` bloquea `/admin` y `/cuenta`.
- **Datos estructurados** `LocalBusiness` con nombre, dirección, teléfono, horarios y redes de la configuración, en el inicio.
- **Caché de contenido (W9 de 2.3):** módulo `src/core/web/content-cache.ts` con vencimiento de 30 s y vaciado explícito; lo llaman publicar, restaurar, guardar un banner, editar el menú y (cuando existan) cambiar un precio o una promo. La prueba verifica que publicar se ve **al instante** y que un banner vence en su hora.
- **Aceptación:** el HTML recibido sin JavaScript contiene el contenido y los metadatos; el sitemap lista solo lo publicado; publicar se ve de inmediato.
- **Pruebas:** unitarias de la caché (reloj simulado) y del armado del sitemap; integración de que una página no publicada no está en el sitemap; e2e que pide la página sin ejecutar JavaScript.
- **Ayuda:** tema "Cómo aparece tu web en Google".

> **Anotaciones al ejecutar W9 (2026-12-01):**
>
> - **Caché de contenido** (`src/core/web/content-cache.ts`): en memoria, por proceso, 30 segundos, hasta 500 entradas. Guarda el sitio (marco, menú, pie y banners), cada página publicada con sus medios, las preguntas frecuentes y los datos estructurados. **Se vacía entera** al terminar bien cualquier acción marcada con `invalidatesWebContent: true` (publicar, sacar, borrar y editar páginas; banners; menú; preguntas frecuentes; medios; datos, marca, módulos, seguridad y horarios del negocio). **Guardar un borrador no la vacía** (no cambia lo público). El sitio vence antes si empieza o termina un banner (`nextBannerChange`). Nunca guarda un error ni lo que se leía mientras alguien la vació. Con más de una instancia del servidor, el techo de desactualización es de 30 segundos.
> - La caché está **apagada en las pruebas de integración** (`tests/helpers/integration-setup.ts`); las pruebas de la caché la prenden.
> - **SEO por página:** título (hasta 70), descripción (hasta 160) e imagen para compartir; si faltan, se arman del título de la página, del primer texto y de la nota del pie. La imagen para compartir cuenta como medio en uso. Metadatos con `metadataBase` desde `APP_URL` (cada instalación el suyo; ya no hay descripción de la plataforma en la web), dirección canónica, Open Graph y Twitter.
> - **`/sitemap.xml`** (inicio, páginas publicadas y preguntas frecuentes si hay) y **`/robots.txt`**: **solo producción se indexa**; el sistema interno, `/api`, las cuentas y la vista previa quedan afuera. Ambos se arman al servir, nunca al construir.
> - **Datos estructurados** `LocalBusiness` en el inicio, con lo cargado (nombre, dirección, teléfono, email, horarios, redes y logo), escapados para que un nombre no pueda cerrar la etiqueta.
> - Las rutas `sitemap.xml` y `robots.txt` ya estaban en las direcciones reservadas.

### W10. Cierre

Revisión de seguridad **del código nuevo** (`14`, sección 7, y las reglas de `08`, sección 4): saneado de texto, enlaces, subidas, videos por identificador, vista previa con sesión, formulario de consulta con captcha y límite de envíos, y que **ninguna acción del CMS** escapa de `defineAction`. Suite completa, e2e a 360 px y escritorio, recorrido de todas las pantallas nuevas, y registro de horas **reales** de cada paso (la etapa 0 quedó sin ese dato).

> **Registro del cierre (2026-12-01).**
>
> - **Revisión de seguridad hecha:** `etapa-1-revision-de-seguridad.md` (5 hallazgos corregidos, ocho riesgos aceptados o pendientes, entre ellos las claves que había en el historial de git).
> - **Suite completa: la corre el usuario**, a pedido suyo, al terminar la etapa. Durante la ejecución solo se corrieron las pruebas de lo tocado en cada paso, más lint, tipos, formato y `db:check`; los e2e de cada paso se corrieron en celular y escritorio.
> - **Qué se entregó:** 10 pasos (W1 a W10), 7 migraciones (0013 a 0019), 11 tipos de bloque (portada, texto, imagen, tarjetas, atracciones, galería, cumpleaños y eventos, preguntas frecuentes, contacto y mapa, botón de reserva, formulario de consulta), páginas con borrador, vista previa, publicación e historial, biblioteca de medios, banners programados, menú editable, rol de editor de contenidos, SEO, sitemap y caché. 23 temas de ayuda en total.
> - **Tiempos (calibración):** los commits de cada paso están en el historial. De W1 (19:30) a W9 (21:52) pasaron **2 h 22 min de tiempo de pared** para nueve pasos, **incluyendo pausas del usuario y sus revisiones**, así que no se puede abrir por paso ni por tamaño. Con el mismo criterio de la etapa 0, **no se tocan las horas por tamaño de `10`** hasta que el usuario sume las suyas (revisión, decisiones y pruebas a mano). Lo que sí se vio: la ejecución con Sonnet fue **mucho más rápida que lo estimado**; lo que más llevó fue estabilizar las pruebas de punta a punta (esperas que no esperaban lo que creían) y los hallazgos de seguridad.
> - **Lo que quedó afuera a propósito (sección 5) y lo que depende del usuario:** el diseño final con el material del cliente (hoy la identidad es neutra y sale de la configuración), el bloque de packs y precios (etapa 3), el botón de reserva real (etapa 4), el widget de Turnstile con claves reales, la subida real a R2 y el recorte probados a mano, la rotación de las claves y la limpieza del respaldo de git.

## 5. Qué queda afuera de la etapa 1

Precios y promociones en la web (etapa 3), reserva web y su botón real (etapa 4), cuenta y consentimientos (etapa 2), subida de videos propios, blog o novedades, popups promocionales, varios idiomas (`08`, sección 6, siguen sin decidir y no se construyen), píxel de Meta y Analytics, pie legal con botón de arrepentimiento y Data Fiscal (esperan al abogado y al contador, `14`, sección 11).

## 6. A confirmar por el usuario

1. Las propuestas W1 a W8 de la sección 2.2.
2. **Los cuatro puntos de la sección 2.3**, sobre todo el primero (caché en vez de páginas estáticas).
3. Si conviene ejecutar **solo W1 y W2 primero** (tema y preguntas frecuentes, lo que necesita la reserva) y dejar W3 a W9 para después de las reservas, como permite `10`, sección 5.3.
4. Si crea la cuenta de Turnstile ahora o el formulario de consulta queda apagado.
