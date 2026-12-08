# Plan por etapas y estimación (etapa 3, segunda versión)

> Estado: **plan a nivel de tareas completo y con la estimación verificada** (2026-11-14), rehecho después de la revisión general de ese día. El plan de ejecución detallado se escribe antes de ejecutar cada etapa (sección 1.c). **El de la etapa 0 ya está escrito, aprobado y ejecutado** (`etapas/etapa-0-base.md`); el de la etapa 1 está **aprobado y ejecutado** (`etapas/etapa-1-web-y-cms.md`, con su revisión de seguridad); el de la etapa 2 está **aprobado y ejecutado** (`etapas/etapa-2-clientes-y-consentimientos.md`, con su revisión de seguridad; 2026-12-02); el de la etapa 3 está **aprobado y ejecutado** (`etapas/etapa-3-catalogo-precios-y-promociones.md`, con su revisión de seguridad; 2026-12-05; la suite completa pasó ese día); el de la etapa 4 está **aprobado** (`etapas/etapa-4-reservas-y-aforo.md`, 2026-12-05; suma la tarea 5.1); los de las demás etapas todavía no existen. Las etapas, el orden y los tamaños son **propuesta de Claude**. Las horas por tamaño son **hipótesis** que se calibran con datos reales al terminar la etapa 0 (ver `06`, sección 0).
>
> Decidido por el usuario: se planifica todo el proyecto; la **entrega 1** es la web (con CMS) y la gestión de reservas; la **entrega 2** es la gastronomía. Dentro de la entrega 1, **lo más importante son las reservas**; la web con CMS se entrega junto si llega a tiempo (sección 5.3).
>
> Qué cambió respecto de la primera versión: sección 5.5.

## 1. Cómo leer este plan

Cada tarea tiene un **tamaño**, y cada tamaño equivale a horas en tres componentes: planificación (usuario + Claude), ejecución (Claude Sonnet) y pruebas y correcciones (usuario).

| Tamaño | Planificación | Ejecución (Sonnet) | Pruebas | **Horas del usuario** (planificación + pruebas) |
|---|---|---|---|---|
| S | 0,5 h | 0,75 h | 0,75 h | 1,25 h |
| M | 1 h | 2 h | 1,5 h | 2,5 h |
| L | 2,5 h | 4,5 h | 4 h | 6,5 h |
| XL | 5 h | 9 h | 8 h | 13 h |

Sobre esa base se suman:
- **Planificación y cierre de cada etapa:** unas 5 h por etapa (3,5 h de planificación y 1,5 h de **revisión de seguridad** al cierre; ver `14`, sección 10).
- **Pruebas integrales y de regresión** antes de cada entrega: +10 % de las horas del usuario.
- **Margen para imprevistos:** +25 % en todo.

### 1.b. Cuándo una tarea está terminada (decidido por el usuario, 2026-11-14)

**Cada funcionalidad se entrega con sus pruebas automáticas**, para que una modificación o una funcionalidad nueva no rompa lo anterior. Una tarea está terminada cuando:

1. Tiene **pruebas automáticas de lo nuevo**, escritas en la misma ejecución que el código.
2. **Toda la suite pasa**, no solo las pruebas nuevas.
3. Cada acción del servidor **declara y valida su permiso** (`14`, sección 3).
4. Se ve bien **en celular primero**, y después en tablet y escritorio.
5. Un error corregido deja **una prueba que lo reproduce**.
   - **Un solo componente para cada cosa** (decidido el 2026-11-14): buscador, filtros, selectores y diálogos son siempre los de `src/ui`, con el mismo aspecto y el mismo funcionamiento en toda la app. Una pantalla no arma el suyo.
6. **La ayuda está al día** (decidido el 2026-11-14): si cambió o se agregó un flujo del sistema interno, tiene su tema en el centro de ayuda; si cambió un paso que hace el cliente en la web, tiene su pregunta frecuente. Ver `17`.
7. **Los cambios de base van por migración, nunca con push** (decidido el 2026-11-14): la tarea incluye su migración generada y versionada. Ver `02`, sección 5.b.
8. **Toda tabla nueva lleva las cuatro columnas de auditoría** (`created_at`, `updated_at`, `created_by`, `updated_by`; decidido el 2026-11-14). Ver `09`, sección 1.
9. **Nada queda a medias** (confirmado el 2026-11-14): si la tarea escribe más de una cosa, va en una sola transacción y tiene una prueba que la corta a propósito; si habla con un servicio externo, guarda la intención, llama y guarda el resultado, sin repetir a ciegas. Ver `09`, sección 2.8.

Cómo se arma la suite (tarea 0.11):

| Nivel | Qué cubre |
|---|---|
| Pruebas unitarias | Reglas de negocio puras: precios y promos, disponibilidad, cálculo de neto e IVA, cobertura de consentimientos, permisos efectivos |
| Pruebas de integración, contra una MySQL real de prueba | Acciones del servidor, migraciones, y **concurrencia del aforo** (dos reservas por el último lugar) |
| Pruebas de punta a punta, en tamaño de celular | Flujos críticos: reserva web con pago, carga rápida en recepción, check-in, cobro y comprobante, publicar una página |
| Proveedores simulados | Mercado Pago, ARCA, PrintNode y email se reemplazan por dobles de prueba, gracias a sus interfaces |

- **La suite corre sola** en cada subida a `develop` y en cada pedido de integración. Si falla, **no se despliega a test** ni se integra a `main`.
- Los tamaños de la tabla asumen que las pruebas se escriben junto con el código. Si en la etapa 0 se ve que la ejecución tarda más por eso, se ajusta en la calibración.
- Referencia de experiencia: conmomet ya tiene una suite de integración y un plan de pruebas propio.

### 1.c. Qué hace falta para ejecutar una etapa sin dudas

Las ejecuciones las hace Sonnet, así que **no puede quedar nada librado a su criterio**. Este documento tiene una línea por tarea: alcanza para estimar, **no para ejecutar**. Antes de ejecutar una etapa se escribe su **plan de ejecución** (son las 3,5 h de planificación por etapa que ya están en la estimación), un documento por etapa en `docs/etapas/`.

Por cada tarea, el plan de ejecución dice:

1. **Objetivo y alcance:** qué entra y qué queda explícitamente afuera.
2. **De qué depende** (tareas anteriores) y en qué orden se ejecuta.
3. **Carpetas y archivos** que se crean o se tocan, según la estructura de `02`, sección 2.
4. **Esquema físico:** tablas y columnas con tipo, nulos, valores por defecto, claves e índices (el modelo de `09` es lógico y no llega a ese detalle), y su **migración**.
5. **Acciones del servidor**, cada una con su permiso y su validación de entradas.
6. **Pantallas y componentes**, pensados primero para celular.
7. **Reglas de negocio** con ejemplos y casos borde.
8. **Criterios de aceptación** que se pueden comprobar.
9. **Pruebas a escribir:** unitarias, de integración y de punta a punta.
10. **Ayuda:** qué tema o pregunta frecuente se agrega o se actualiza.
11. **Variables de entorno y configuración** nuevas.

Una etapa está lista para ejecutar cuando:

- Su plan de ejecución está escrito y revisado por el usuario.
- Las **herramientas** que usa están cerradas (`02`, sección 5.c).
- Las **respuestas del cliente** que la frenan están (`18`, sección 10), o se definió el valor inicial.
- Las **cuentas y accesos** que necesita existen (tabla de abajo).

**Cuentas y accesos que tiene que crear el usuario** (Sonnet no puede crearlos):

| Antes de | Hace falta |
|---|---|
| Etapa 0 | Repositorio privado en GitHub; cuenta de Docker Hub con un token; proyectos de Railway de test y de producción (servicios `web` y `worker`, y MySQL); dos espacios en R2 (público y privado) con sus claves; credenciales de Google para el ingreso; cuenta de email con el dominio verificado; cuenta de registro de errores |
| Etapa 5 | Credenciales de prueba de Mercado Pago |
| Bloque A | Cuenta de PrintNode y el cliente instalado en la PC del local |
| Bloque C | Certificado de homologación de ARCA |

## 2. Entrega 1: web y gestión de reservas

### Etapa 0. Base del sistema

| # | Tarea | Tamaño |
|---|---|---|
| 0.1 | Repo (una sola app Next, organizada por módulos, con la lógica de negocio separada de Next), Drizzle con **migraciones versionadas (sin push)**, MySQL, lint y formato | M |
| 0.2 | **Despliegue como conmomet, en un solo repo** (`02`, sección 7.2): un `Dockerfile` (Next `standalone`), una imagen para los servicios `web` y `worker`; flujo que publica la imagen en Docker Hub desde `main` (despliegue manual a producción); Railway conectado a `develop` (automático a test); migraciones al arrancar `web`; variables y secretos; ambiente de test cerrado y con credenciales de prueba | M |
| 0.3 | Autenticación de **clientes**: Google como camino principal, o email y contraseña con verificación (este camino queda apagado en producción mientras no haya servicio de email); **superadmin creado por variables de entorno**, con segundo factor | L |
| 0.4 | **Roles y permisos**: catálogo en código, un rol por persona, permisos extra, jerarquía, autorización en el momento, pantalla "quién puede hacer esto" (ver `15`) | L |
| 0.5 | Configuración tipada (plataforma y negocio), módulos prendidos/apagados, caché | M |
| 0.6 | Sedes, **horarios y días de apertura configurables**, **registro de feriados** (carga a mano y por planilla) y horarios especiales por fecha | M |
| 0.7 | Design system y tema base: tokens, layouts del admin **mobile first** y **componentes únicos** (buscador, filtros, selectores: uno solo de cada uno para toda la app) | L |
| 0.8 | Auditoría e importaciones genéricas (`import_jobs`) | M |
| 0.9 | Almacenamiento en R2 (**público y privado separados**) y procesamiento de imágenes | M |
| 0.10 | Script de alta de instancia nueva (genera secretos propios) y datos iniciales | S |
| 0.11 | **Suite de pruebas**: unitarias, de integración contra MySQL (armada con las migraciones) y de punta a punta; verificación de que esquema y migraciones coinciden; flujo `ci.yml` que frena el despliegue si falla (sección 1.b y `02`, sección 7.2) | L |
| 0.12 | Email transaccional **preparado** (todavía no hay servicio: no envía), plantillas base y registro de notificaciones | M |
| 0.13 | **Tareas en segundo plano**: cola sobre MySQL (sin Redis) y tareas programadas | M |
| 0.14 | **Backups** como conmomet (flujo diario: copia comprimida a R2 privado, 30 días) más prueba de restauración; registro de errores, salud del servicio y alertas | M |
| 0.15 | **Base de seguridad**: `authorize` obligatorio en cada acción (con prueba que lo verifica), **lookups** para los selectores, límite de peticiones, validación de entradas, cabeceras | M |
| 0.16 | Autenticación del **personal**: ingreso personal con usuario y contraseña (segundo factor para admin) y **puestos del local** (dispositivos enrolados) donde cada uno se identifica con su PIN; PIN en el momento, bloqueo por intentos y cierre por inactividad | L |
| 0.17 | **Centro de ayuda del sistema interno**, como en conmomet: un tema por tarea, índice con palabras clave, buscador, **botón de ayuda en cada pantalla** y prueba que valida el índice; **sin filtro, todos ven todo** (ver `17`) | S |

**Plan de ejecución:** `etapas/etapa-0-base.md` (orden de los pasos, tablas, acciones, pantallas, criterios de aceptación y pruebas de cada tarea).

**Al terminar esta etapa se calibran las horas por tamaño** con lo que realmente llevó.

### Etapa 1. Diseño, web pública y CMS

| # | Tarea | Tamaño |
|---|---|---|
| 1.1 | Diseño: identidad con el material del cliente, maquetas de inicio, reserva, cumpleaños y cuenta (con las capturas de `design-references/`) | XL |
| 1.2 | Tema de la web pública: estructura, cabecera, pie, navegación, celular primero | L |
| 1.3 | CMS: páginas, versiones, editor de bloques, vista previa, publicar, historial | XL |
| 1.4 | Bloques: portada con imagen o video, packs y precios desde el catálogo, galería, atracciones, cumpleaños, preguntas frecuentes, contacto y mapa, botón de reserva | L |
| 1.5 | Banners programados (desde/hasta, escritorio y celular) | M |
| 1.6 | Biblioteca de medios: subida, recorte, variantes, videos | L |
| 1.7 | SEO, sitemap, datos estructurados y páginas pre-renderizadas que se regeneran al publicar, al cambiar precios y por tiempo | M |
| 1.8 | Rol de editor de contenidos y menú editable | S |
| 1.9 | **Ayuda pública: página de preguntas frecuentes** que explica cómo se hace cada paso, con buscador y secciones. **Dos fuentes:** las de cómo funciona el sistema (nuestras, en el código) y las del local (editables); el local **ordena todas** y puede **ocultar** las nuestras, desde una pantalla simple (ver `17`) | M |

Las tareas 1.1 y 1.2 (**diseño y tema**) las necesita la reserva web, así que van temprano, junto con la 1.9 (**preguntas frecuentes**), que no depende del CMS. Las 1.3 a 1.8 (**CMS**) pueden ir al final (sección 5.3).

### Etapa 2. Clientes, familias y consentimientos

| # | Tarea | Tamaño |
|---|---|---|
| 2.1 | Clientes, participantes, relaciones, instituciones y datos de facturación; **búsqueda y autocompletado** en recepción (los datos se cargan una sola vez) | L |
| 2.2 | Portal del cliente: registro, mi familia, mis reservas, mis consentimientos | L |
| 2.3 | Documentos legales versionados: ABM, publicar, "exige volver a firmar" | M |
| 2.4 | Firma digital, cobertura de participantes (incluida la firma por contingente), PDF con copia al firmante y aviso de versión nueva | L |
| 2.5 | Opt-in de marketing con historial y consentimiento de datos | S |
| 2.6 | **Vincular una cuenta nueva con una ficha existente** (por email verificado, por DNI con código, o aprobación en recepción) y **fusión de fichas duplicadas** | M |

**Plan de ejecución:** `etapas/etapa-2-clientes-y-consentimientos.md` (aprobado y ejecutado el 2026-12-02; diez pasos, C1 a C10; revisión de seguridad en `etapas/etapa-2-revision-de-seguridad.md`).

### Etapa 3. Catálogo, precios y promociones

| # | Tarea | Tamaño |
|---|---|---|
| 3.1 | Unidades de negocio, categorías, productos por tipo, variantes, historial de precios | L |
| 3.2 | Combos y paquetes con grupos y opciones, con cantidad **por persona o por evento** | M |
| 3.3 | Reglas de precio por día, franja y feriado, y **por modalidad** (variante del producto) | M |
| 3.4 | Promociones (2x1, 3x2, porcentaje, monto, canal) con **dos ventanas** (para qué franjas vale y cuándo se puede comprar) y su motor de cálculo | L |

**Plan de ejecución:** `etapas/etapa-3-catalogo-precios-y-promociones.md` (**aprobado y ejecutado el 2026-12-05**; ocho pasos, CA1 a CA8; suma los bloques de precios y promociones de la web que la etapa 1 dejó pendientes; revisión de seguridad en `etapas/etapa-3-revision-de-seguridad.md`).

### Etapa 4. Reservas y aforo (la pieza crítica)

| # | Tarea | Tamaño |
|---|---|---|
| 4.1 | Zonas, productos de salto, plantillas de franjas (50 + 10 configurable) | M |
| 4.2 | Generación automática de franjas (a partir de horarios y excepciones) y bloqueos | M |
| 4.3 | **Motor de disponibilidad** con control de concurrencia y pruebas | XL |
| 4.4 | **Reserva web**: fecha, productos (con adicionales como las **medias**), datos y pago; retención de 15 minutos con límites contra el abuso; celular primero | XL |
| 4.5 | **Carga rápida en recepción**: autocompletado, saltador sin datos, reserva sin nombrar participantes | L |
| 4.6 | Descuentos inmediatos con topes por rol y autorización en el momento | M |
| 4.7 | Cancelación, reprogramación y vencimientos | M |
| 4.8 | **Tablero visual de franjas y aforo** (día, semana, ahora). Es la primera pantalla en vivo: incluye la pieza común de actualización y el aviso de "sin conexión" (`02`, sección 5.d) | L |
| 4.9 | Avisos: confirmación, recordatorio, "llegá 15 minutos antes" | M |
| 4.10 | **Cierre de un día con reservas**: aviso a los clientes y reprogramación o devolución en bloque | M |

**Plan de ejecución:** `etapas/etapa-4-reservas-y-aforo.md` (aprobado el 2026-12-05; trece pasos, RS1 a RS13; **ejecutada el 2026-12-08**, falta la suite completa que corre el usuario). **Suma la tarea 5.1** (ventas, líneas y descuentos, L), que se adelanta de la etapa 5 porque la reserva crea su venta en la misma transacción; el pago web usa un proveedor simulado hasta que la etapa 5 conecte Mercado Pago. Las ventas se registran **como en un sistema contable** (nunca se modifican; se corrigen con notas de crédito). Calendario: ≈ 3,8 semanas para la etapa 4 y ≈ 1,1 para la 5; el total no cambia.

**Heredado de la etapa 3** (decidido por el usuario el 2026-12-05, `etapas/etapa-3-catalogo-precios-y-promociones.md`, punto 3 de la sección 2.3): la **pantalla rápida del encargado para pausar la venta web de un producto o apagar un talle**, con permiso propio y PIN, se construye con la reserva web (tarea 4.4). En la etapa 3 lo hace el admin desde el producto.

**Heredado de la etapa 2** (decidido por el usuario el 2026-12-02, `etapas/etapa-2-clientes-y-consentimientos.md`, sección 2.3, punto 1): la migración que crea `bookings` agrega la **clave foránea de `consent_signatures.booking_id`**, que en la etapa 2 queda sin ella. Las firmas con reserva cubren solo esa reserva; la regla de cobertura ya lo contempla.

### Etapa 5. Ventas y pagos online

| # | Tarea | Tamaño |
|---|---|---|
| 5.1 | Ventas, líneas y descuentos (base del núcleo), fecha de negocio y numeración. **Se adelanta a la etapa 4** (paso RS3 de su plan, decidido el 2026-12-05) | L |
| 5.2 | **Mercado Pago**: checkout, avisos con firma validada e idempotentes, seña y saldo, pago tardío, devoluciones, contracargos y conciliación diaria | XL |
| 5.3 | Reportes básicos: reservas, ocupación, ventas por unidad de negocio | M |

### Bloques de la entrega 1

Decidido por el usuario (2026-11-14): entran **todos menos D**. El alcance es **flexible**: si el calendario aprieta, se recorta por acá y no por las reservas.

| Bloque | Tareas | Tamaño |
|---|---|---|
| **A. Check-in** | Escaneo de QR, validación y firma de consentimientos en tablet, pulsera o color, **entrega de lo pagado por la web** (medias) (L); aforo en vivo y timers (M); **impresión de tickets** con PrintNode detrás de `PrintProvider` (M, decidido; ver `12`) | L + M + M |
| **B. Cobro presencial** | Cajas, turnos, movimientos y arqueo (L); venta de mostrador de salto y medias (L) | 2 L |
| **C. Facturación ARCA** | Emisor, puntos de venta, certificado, ticket de acceso compartido y cifrado, WSFE con emisión sin duplicar, comprobantes A/B/C, notas de crédito, QR, comprobante por pago y descargable desde la cuenta, interno → fiscal, regla por medio de pago, pantalla "Probar conexión" (XL); homologación y ajustes (L). Requisitos en `04`, sección 10 | XL + L |
| **D. Combos en el check-in** | Venderlos como productos simples, sin comanda. **No entra:** espera a la gastronomía | S |
| **E. Cumpleaños y eventos** | **Armador de paquetes para que el cliente cree los suyos**: qué incluye, modalidades (sala abierta o cerrada), precios por día, horario y modalidad, mínimos, bonificados, acompañantes, días y horarios, adicionales (XL); eventos, salones sin superposición, ajuste de invitados y cierre (L); invitación digital con consentimiento (L); **eventos con fecha propia y entrada** (por ejemplo, una fiesta de Halloween), con uso exclusivo opcional de la zona (M) | XL + 2 L + M |
| **F. Importación de contingentes** | Plantilla, validación, duplicados y reserva grupal | L |
| **G. Gift cards** | Diseños, emisión, envío y canje (por producto y por monto) | L |
| **H. Migración desde Neftis** | Importador del listado completo de clientes que exporta Neftis (datos, fechas de nacimiento, cumpleaños, saldo de puntos). El archivo tiene datos personales: **nunca se sube al repositorio** | M |
| **I. Registro de incidentes** | Carga, adjuntos privados y consulta (ver `09`, sección 9.b). Sumado en la revisión | M |

**Heredado de la etapa 2** (decidido por el usuario el 2026-12-02, `etapas/etapa-2-clientes-y-consentimientos.md`, sección 2.3, punto 1). Las firmas que valen solo para una reserva se construyen cuando la reserva existe. La etapa 2 deja listas las columnas (`booking_id`, `organization_id`, `anonymous_count`, canal `group_link`) y la regla de cobertura con sus pruebas:
- **Bloque A:** la firma del adulto por **"N saltadores sin identificar"** en el check-in, atada a la reserva. La **firma en la tablet desde la ficha del cliente** (vista cerrada en un puesto) ya llega hecha en la etapa 2: el bloque A solo la conecta con el check-in (aprobado el 2026-12-02, punto 4 de la sección 2.3 de ese plan).
- **Bloque F:** el **enlace de firma del contingente** (canal `group_link`), con el que el responsable firma una vez por todos los chicos de la reserva grupal.

### Salida a producción

| Tarea | Tamaño |
|---|---|
| Ensayo de la migración con datos reales, lista de control de salida, procedimientos en papel (corte de internet, caída de la plataforma) y **capacitación del personal** | L |
| **Marcha blanca**: dos semanas con el sistema en uso real y Neftis todavía disponible como respaldo, corrigiendo lo que aparezca | 2 semanas de calendario |

### Hitos

Los hitos son **puntos de control en el ambiente de test**:

1. **Hito 1: base lista y diseño aprobado** (etapa 0, tareas 1.1 y 1.2).
2. **Hito 2: reservas online con pago** (etapas 2 a 5). Incluye una **prueba con el personal real del local** de la carga rápida y el tablero de aforo. No es opcional: la simplicidad es el requisito central y es el primer momento en que se puede medir.
3. **Hito 3: operación en el local** (bloques A a I).
4. **Hito 4: web completa con CMS** (tareas 1.3 a 1.8).
5. **Salida a producción** y marcha blanca.

### Qué se puede hacer en paralelo

Por defecto, **una ejecución de código por vez**, con planificación o correcciones en paralelo (decidido). Después de la etapa 0, el diseño y la web, clientes y consentimientos (etapa 2) y catálogo (etapa 3) no dependen entre sí. La etapa 4 necesita la 2 y la 3; la 5 necesita la 4.

## 3. Entrega 2: gastronomía

| # | Tarea | Tamaño |
|---|---|---|
| 6.1 | Investigación y skill de gastronomía (Vendty, Fudo, Maxirest…) | M |
| 6.2 | Modificadores, adiciones y productos agotados | M |
| 6.3 | Inventario base: artículos, presentaciones, unidades argentinas, un depósito por sede, existencias | L |
| 6.4 | Recetas, subrecetas en dos modos y elaboraciones | XL |
| 6.5 | Motor de descuento de stock por venta (combos, variaciones, recetas) | L |
| 6.6 | Conteos físicos, merma y consumo teórico vs. real | L |
| 6.7 | Valuación y capital en inventario | M |
| 6.8 | Salón: áreas, mesas y plano editable | L |
| 6.9 | Cuentas de mesa: rondas, notas, mover, unir, cambiar de mesa | L |
| 6.10 | Comandas por sector y pantalla de cocina en tiempo real, con reconexión, latido y sincronización al reconectar (`02`, sección 5.d) | XL |
| 6.11 | App del mozo (celular) | L |
| 6.12 | QR en mesa: pedido del cliente, solo con la mesa abierta por el personal | L |
| 6.13 | Salidas sin cobro (cortesía, error, consumo interno) y saldos por beneficiario | M |
| 6.14 | División de cuentas con comprobante por parte | L |
| 6.15 | **Agente de impresión propio.** **Condicionada:** se arranca y se sigue con PrintNode; el agente propio solo se hace si el costo mensual lo justifica (ver `12`) | XL |
| 6.16 | Reportes de gastronomía, food cost y márgenes | M |

Se suman acá: los combos en el check-in (bloque D), el descuento diferido de stock de los eventos (M) y el control de stock de las medias (en la entrega 1 se venden sin inventario; al llegar el inventario se vincula cada talle a su artículo y se carga el conteo inicial, ver `09`, sección 7.b).

## 4. Después

| Módulo | Tamaño | Notas |
|---|---|---|
| Compras y proveedores (precio por proveedor, historial, IVA compras) | L + L + M | Referencia: el sistema propio del usuario |
| Fidelización (puntos, canjes) | L + M | Arranca con el saldo importado de Neftis |
| CRM y automatizaciones | XL + L | |
| Bandeja de mensajes unificada | XL + L | Más el trámite de Meta (2 a 6 semanas, externo) |
| Redes sociales con IA | M | Opcional |
| Trabajo sin internet | Nivel 2: M a L · Nivel 4: varias XL (≈ 4 a 6 semanas) | Ver `13`. El nivel 1 (doble conexión con 4G y UPS) no requiere desarrollo |
| **Gestión de personal** (ficha, fichaje desde el celular con ubicación, liquidación de sueldos de jornalizados y mensualizados) | Sin estimar | Pedido por el usuario el 2026-11-14 para una etapa siguiente. La **liquidación de sueldos** lleva un plan específico y meticuloso aparte (decidido). Ver `16` |

## 5. Estimación

### 5.1. Horas

| Bloque | Horas del usuario | Horas de ejecución (Sonnet) |
|---|---|---|
| **Entrega 1, núcleo** (etapas 0 a 5) | **≈ 363 h** | ≈ 210 h |
| A. Check-in | ≈ 16 h | ≈ 11 h |
| B. Cobro presencial | ≈ 18 h | ≈ 11 h |
| C. Facturación ARCA | ≈ 27 h | ≈ 17 h |
| E. Cumpleaños y eventos | ≈ 39 h | ≈ 25 h |
| F. Contingentes | ≈ 9 h | ≈ 6 h |
| G. Gift cards | ≈ 9 h | ≈ 6 h |
| H. Migración | ≈ 3,5 h | ≈ 2,5 h |
| I. Registro de incidentes | ≈ 3,5 h | ≈ 2,5 h |
| Salida a producción | ≈ 9 h | ≈ 6 h |
| **Entrega 1 completa** | **≈ 497 h** | ≈ 297 h |
| **Entrega 2, gastronomía** | **≈ 152 h** | ≈ 91 h |

Cómo se llega al núcleo de la entrega 1: 49 tareas (4 S, 24 M, 16 L, 5 XL) dan 234 h del usuario y 168 h de ejecución; se suman 30 h de planificación y cierre de etapa (6 × 5), +10 % de pruebas integrales y +25 % de margen. Los bloques llevan los mismos +10 % y +25 %. Escribir la ayuda de cada funcionalidad va **dentro del tamaño de cada tarea**; si en la etapa 0 se ve que no alcanza, se ajusta en la calibración.

### 5.2. Calendario

Con **30 h por semana** del usuario (decidido) y el **escenario realista** (decidido: una ejecución por vez, con planificación en paralelo; se cuenta el 40 % de la ejecución como espera).

| Tramo | Semanas | Acumulado |
|---|---|---|
| Etapa 0 (base) | ≈ 3,7 | 3,7 |
| Diseño, tema y preguntas frecuentes (1.1, 1.2 y 1.9) | ≈ 1,4 | 5,1 |
| Etapa 2 (clientes y consentimientos) | ≈ 1,7 | 6,8 |
| Etapa 3 (catálogo y promos) | ≈ 1,3 | 8,0 |
| Etapa 4 (reservas y aforo, con la tarea 5.1) | ≈ 3,8 | 11,8 |
| Etapa 5 (pagos y reportes) → **hito 2: reservas online con pago** | ≈ 1,1 | **≈ 12,9** |
| Bloques A, B, C, E, F, G, H e I → **hito 3: operación en el local** | ≈ 5,2 | **≈ 18,1** |
| CMS (1.3 a 1.8) → **hito 4: web completa** | ≈ 2,0 | ≈ 20,1 |
| Salida a producción | ≈ 0,4 | **≈ 20,5** |
| Marcha blanca | 2 de calendario | ≈ 22,5 |
| **Entrega 2 (gastronomía)** | ≈ 6,3 | |

- **Núcleo de la entrega 1** (etapas 0 a 5 completas, con el CMS): ≈ 14,9 semanas.
- **Entrega 1 completa:** ≈ **20,5 semanas**, más dos de marcha blanca. Durante la marcha blanca ya se puede planificar la entrega 2.
- Sensibilidad según cuánto se espere a las ejecuciones: ≈ 18,5 semanas si casi no se espera (20 %), ≈ 22,5 si se espera mucho (60 %).
- Los límites de uso de Claude pueden sumar días que no se pueden prever. Conviene **registrar las pausas** durante la etapa 0 para incluirlas en la calibración.
- No incluye las esperas externas de la sección 5.4.

### 5.3. Alcance y prioridad de la entrega 1

**Decidido por el usuario:**
- "Reservas al 100 %" incluye check-in (A), cobro presencial (B), facturación ARCA (C), cumpleaños y eventos (E), contingentes (F), gift cards (G) y migración (H). No incluye los combos de comida en el check-in (D).
- **(2026-11-14, revisión)** El alcance está cerrado pero es **flexible**: **lo más importante son las reservas**, y la web con CMS se entrega junto **si llega a tiempo**.

**Orden (propuesto por Claude, confirmado por el usuario el 2026-11-14):** el de la tabla 5.2, con el **CMS al final**.
- Las reservas quedan listas para salir alrededor de la **semana 18,5** (hito 3 más la salida a producción), con una web simple y con la marca del cliente (tareas 1.1 y 1.2), sin editor.
- Si el CMS llega a tiempo, sale todo junto en la **semana 20,5**. Si no, las reservas salen igual y el CMS llega unas dos semanas después.
- Si hiciera falta recortar más, el orden sugerido para postergar es: I (incidentes), G (gift cards), F (contingentes), E (cumpleaños).

Esto reemplaza la decisión anterior de "todo junto en la semana 16,5", que no dejaba margen si algo se atrasaba.

### 5.4. Esperas externas (no son horas nuestras, pero corren el calendario)

**Para iniciar en la semana 1**, porque tardan y bloquean etapas:

| Trámite | Tiempo típico | Qué bloquea |
|---|---|---|
| **Condición fiscal del emisor** y preguntas al contador (`18`, sección 5) | Días | Bloque C |
| **Certificado y homologación de ARCA**, y **punto de venta de tipo web services** | 1 a 3 semanas | Bloque C |
| **Credenciales de Mercado Pago** (prueba y producción) | Días | Etapa 5 |
| **Textos legales de consentimiento** y preguntas al abogado (`18`, sección 6) | Variable | Etapa 2 |
| **Exportación de clientes de Neftis** (una muestra, para armar el importador) | Días | Bloque H |
| **Marca y modelo de las impresoras** | Días | Bloque A |
| **Verificación del negocio en Meta** | 2 a 6 semanas | WhatsApp y bandeja de mensajes (después) |

Otras esperas:

| Espera | Tiempo típico | Cuándo |
|---|---|---|
| Contenido del cliente (logos, fotos, videos, textos, precios) | Rápido (según el usuario) | Antes del diseño |
| Límites de uso de Claude | No previsible | Durante toda la ejecución |
| Dominio y DNS | Días | Antes de salir |
| Validación del cliente en el ambiente de test | Depende del cliente | Cada hito |

### 5.5. Qué cambió respecto de la primera versión

La entrega 1 pasó de ≈ 16,5 a ≈ 20,5 semanas. No es que el trabajo creció: son cosas que faltaban contar.

| Cambio | Efecto |
|---|---|
| Etapa 0: cuatro tareas nuevas (cola de tareas, backups y monitoreo, base de seguridad, autenticación del personal con dispositivos enrolados); roles y permisos y suite de pruebas pasan de M a L; notificaciones de S a M | + ≈ 1,4 semanas |
| Diseño (1.1) pasa de L a XL: el usuario pidió mucho trabajo de diseño | + ≈ 0,4 |
| Vínculo de cuenta y fusión de fichas (2.6), cierre de un día con reservas (4.10) | + ≈ 0,3 |
| Revisión de seguridad al cierre de cada etapa | + ≈ 0,4 |
| Bloque A: faltaba sumar la tarea de impresión; bloque E: sube por la cantidad de reglas de los cumpleaños | + ≈ 0,5 |
| Registro de incidentes (bloque I) y salida a producción con capacitación | + ≈ 0,6 |
| Centro de ayuda del sistema interno (0.17) y preguntas frecuentes de la web (1.9), pedidos el 2026-11-14 | + ≈ 0,2 |
| Registro de feriados con carga por planilla: la tarea 0.6 pasa de S a M | + ≈ 0,1 |
| Eventos con fecha propia y entrada (bloque E), pedidos el 2026-11-14 | + ≈ 0,15 |

### 5.6. Lo que falta

**Para poder ejecutar** (no cambia la estimación):
1. Crear las **cuentas y accesos** de la etapa 0 (sección 1.c). El plan de ejecución de la etapa 0 y sus herramientas ya están aprobados.
2. Escribir el plan de ejecución de cada etapa siguiente antes de ejecutarla.

**Para cerrar la estimación:**
1. Cuánto tarda el cliente en **validar** cada hito.
2. **Calibración:** recalcular todo al terminar la etapa 0, con las horas reales (incluido cuánto suma escribir la ayuda de cada funcionalidad).
