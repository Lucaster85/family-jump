# Arquitectura

## 1. Tres capas separadas

| Capa | Qué es | En este proyecto |
|---|---|---|
| Código (repo) | La "receta" | Compartido |
| Instalación | La app corriendo | Una por cliente, con su dominio |
| Datos | La base MySQL | Una por cliente; los datos de un local nunca se mezclan con los de otro |

Todas las bases tienen la misma estructura (mismo esquema, migraciones corriendo en cada despliegue). Físicamente: un servidor MySQL por cliente (aislamiento total, más costo) o un servidor con una base por cliente y un usuario distinto para cada una (más barato; si un cliente crece se muda). Multi-tenant (una base con `empresa_id` en todo) **está descartado**.

## 2. ¿Un frontend por cliente o código compartido?

Si cada cliente tiene un proyecto de frontend totalmente independiente, cada funcionalidad nueva hay que agregarla N veces y los proyectos terminan divergiendo. **La opción A (copia por cliente) se descarta.** Opciones evaluadas:

| | A. Repo por cliente (copia) | B. Repo delgado por cliente + paquetes compartidos | C. Monorepo con carpeta por cliente |
|---|---|---|---|
| Funcionalidad nueva | Se agrega N veces ❌ | Se publica versión del paquete y se actualiza en cada repo | Se escribe una vez y llega a todos al desplegar |
| Libertad por cliente | Total | Muy alta | Alta, dentro de la carpeta del cliente |
| Aislamiento de código | Total | Alto | Bajo |
| Fricción | Enorme con el tiempo | Media | La más baja |
| Riesgo | Divergencia segura | Clientes en versiones viejas | Un cambio en el núcleo puede romper la web de un cliente |

**Las tres opciones quedaron descartadas.** Lo decidido (sección 8) es **un solo repo y un solo código, sin carpetas por cliente**: lo que cambia entre clientes es configuración guardada en la base.

**Estructura decidida (2026-11-14): una sola app Next organizada por módulos**, no un monorepo de paquetes. Con un solo código y un solo despliegue, separar en paquetes publicables suma fricción sin dar nada a cambio.

```
src/core/         → lógica de negocio pura, sin dependencias de Next:
                    reglas, cálculos, esquema Drizzle, interfaces de proveedores
src/modules/      → un módulo por carpeta: bookings, customers, consents, catalog,
                    sales, payments, billing, cms, events, staff… (y luego gastronomy,
                    inventory). Cada uno con sus acciones, pantallas y pruebas
src/ui/           → design system tematizable (tokens)
src/app/          → rutas de Next: web pública, portal del cliente, sistema interno
themes/           → temas opcionales para webs muy a medida (sección 8)
```

Reglas:
- **`src/core` no importa nada de Next ni de la interfaz** (lo controla una regla de lint). Así la lógica se puede probar sola y, si algún día hace falta, correr en otro lado (ver `13`, sección 4).
- **Nunca un `if (cliente === "X")`.** Lo que varía se resuelve con configuración, módulos o temas.
- Un módulo no importa las entrañas de otro: se hablan por sus funciones públicas.
- **Todos los clientes en la misma versión.** Cuando haya más de uno, las actualizaciones (y sobre todo los parches de seguridad) se despliegan a todos; lo que no deba verse todavía se apaga por configuración.

## 3. ¿Plataforma unificada o dividida? ¿Y menu-qr?

Dividir conviene para construir y vender; unificar conviene para operar y para el cliente final. Este proyecto se diferencia justamente en lo segundo. Si el parque usara menu-qr como sistema aparte para carta y cocina, habría que construir y mantener integraciones (inicio de sesión único, clientes sincronizados, cuenta abierta compartida, una sola caja y facturación, puntos, mismo dominio y diseño, reportes consolidados, usuarios y roles compartidos). El costo no es dinero sino horas de desarrollo y mantenimiento.

**Decisión del usuario:** menu-qr **no se integra y tampoco se reutiliza como código**. Se toman **ejemplos y experiencia** de ahí; el desarrollo de Family Jump es completamente nuevo.

### Estado de menu-qr (revisado)

Stack: Next.js 16, React 19, **Prisma 5**, MySQL, Tailwind 4, JWT propio, Cloudflare R2, push web. Repo con ~200 commits.

**Ya tiene:** carta pública por slug, carrito, pedidos (delivery/retiro, propinas, descuentos, pagos parciales), **caja con sesiones de apertura/cierre**, cuentas y movimientos, **proveedores con precio por proveedor e historial** (`IngredientSupplierPrice`, `IngredientPriceHistory`), stock, recetas y costeo, alérgenos, venta mayorista, clientes, reportes. Soporta varios restaurantes en una base (`restaurantId`).

**Le falta para un restaurante con salón:** mesas y salón, comandas por sector, pantalla de cocina, modificadores (hoy solo una nota de texto libre por ítem), estado por ítem (hoy es a nivel de orden), cuentas abiertas y división/unión, roles de salón (hoy `ADMIN`, `STAFF`, `ACCOUNTANT`), facturación con ARCA (`invoiceNumber` es un texto), impresión, tiempo real.

**Deuda técnica:** usa Prisma (no Drizzle); montos en `Float` (conviene `Decimal`); nació para EE.UU. (libras/onzas, sales tax, sin IVA); `app/staff/page.tsx` tiene ~2.000 líneas; autenticación JWT propia.

### Tres caminos para el producto nuevo

| | Cómo es | Problema |
|---|---|---|
| Transformar menu-qr | Reformarlo en el lugar | Riesgo para clientes activos en EE.UU. con cada cambio estructural |
| Fork | Copiar el repo y adaptarlo | Arrastra la deuda; terminan siendo dos productos que divergen |
| **Proyecto nuevo, menu-qr solo como referencia** (**decidido**) | Repo nuevo, Argentina-first y por módulos, sin traer código de menu-qr | Hay que armar la base de cero (1–2 semanas, que igual se irían en ordenar menu-qr) |

De menu-qr se toma como **ejemplo y experiencia** (no código): proveedores con historial de precios, costeo de platos, lógica de caja, carta y carrito.

**Argentina-first no es cerrarse a otros países:** la facturación va detrás de una interfaz, con ARCA como primera implementación; otro país sería otra implementación.

## 4. Núcleo y módulos (para que sirva a otros rubros)

```
NÚCLEO: clientes · catálogo genérico · ventas · cobros · cajas · comprobantes
        roles y permisos · proveedores y compras · stock · reportes · marca y web

MÓDULOS: Gastronomía · Parque (reservas, aforo, consentimientos, check-in)
         Eventos · Fidelización · Mensajería
```

- Parque: núcleo + todos. Restaurante sin parque: núcleo + Gastronomía (+ Fidelización). Otro rubro: núcleo + su módulo futuro.
- Cada módulo con su carpeta y sus tablas, prendido o apagado por instalación.

## 5. Stack propuesto

| Necesidad | Propuesta |
|---|---|
| Framework / BD / migraciones | Next.js, MySQL, Drizzle (**decidido**). Los cambios de base van **solo por migración, nunca con push** (**decidido**, sección 5.b) |
| Autenticación | Better Auth. Clientes: **Google** como camino principal, o email y contraseña (**decidido**). Personal: usuario y contraseña con segundo factor para admin, y **PIN solo en dispositivos enrolados** (ver `14`, sección 2) |
| Roles y permisos | Catálogo de permisos en código; un rol por persona más permisos extra, con jerarquía (ver `15`) |
| Pagos | Mercado Pago (Checkout, QR, webhooks) |
| Tiempo real | En la entrega 1 (tablero de aforo) **no hay websockets**: alcanza con consultar cada pocos segundos; para la pantalla de cocina de la entrega 2, SSE o websockets propios (corre en contenedores, no en Vercel). Reglas ante cortes de red: sección 5.d |
| Tareas en segundo plano (vencer retenciones, generar franjas, emails, reintentos de ARCA, conciliación) | **Worker con cola sobre la misma MySQL**, sin Redis: un servicio menos por cliente y por ambiente |
| Archivos | Cloudflare R2, con **dos espacios**: público (medios de la web) y privado (firmas, PDF, importaciones) |
| Email / WhatsApp | Email **preparado pero sin servicio contratado todavía** (decidido el 2026-11-14); cuando se contrate, Resend o similar. WhatsApp Cloud API más adelante |
| UI | Tailwind y shadcn/ui; PWA para las tablets del personal |
| Impresión | **PrintNode** detrás de `PrintProvider` (**decidido**; ver `12`) |
| Pruebas | Unitarias, de integración contra MySQL y de punta a punta; corren solas y frenan el despliegue si fallan (**decidido**; ver `10`, sección 1.b) |
| Errores y backups | Registro de errores con alertas; copia diaria de la base fuera de Railway con prueba de restauración (ver `14`, sección 8) |

El alojamiento está decidido (ver sección 7). Lo no marcado como decidido son propuestas que se confirman al planificar la etapa 0.

## 5.b. Cambios en la base de datos: solo por migración

**Decidido por el usuario (2026-11-14):** cualquier cambio en la base de datos se hace **sí o sí por migración, nunca con un push**.

Cómo se aplica (precisiones de Claude sobre esa regla):

- **El camino es uno solo:** se cambia el esquema en el código, se **genera la migración** con Drizzle, se revisa, se versiona en el repositorio y se **aplica** al desplegar. `drizzle-kit push` no se usa en **ningún ambiente**, tampoco en la computadora de desarrollo; el proyecto no tiene un comando para hacerlo.
- **Una migración ya aplicada no se edita ni se borra:** un error se corrige con una migración nueva.
- **Nada a mano:** no se crean ni se modifican tablas, columnas o índices directamente en la base de test ni en la de producción.
- **Los datos que son parte del sistema** (roles de sistema, configuración inicial, catálogos fijos) también entran por migración o por el script de datos iniciales versionado.
- **La base de las pruebas se arma corriendo todas las migraciones**, igual que en conmomet. Así la suite prueba el mismo esquema que va a producción.
- **La suite verifica que el esquema del código y las migraciones coinciden:** si alguien cambió el esquema sin generar la migración, falla.
- Siguen valiendo las reglas de la sección 7: copia de la base antes de un despliegue con migraciones, y migraciones compatibles hacia atrás.

Por qué importa acá: todas las instalaciones tienen el mismo esquema (sección 8). Con migraciones versionadas, cada cliente llega al mismo estado por el mismo camino; un push deja bases distintas entre sí sin registro de qué cambió.

## 5.c. Herramientas concretas (aprobadas)

La tabla de la sección 5 nombra tecnologías, pero quien ejecuta (Sonnet) necesita la **herramienta exacta** de cada cosa, para no elegir por su cuenta. **Propuesta de Claude, aprobada por el usuario el 2026-11-14**; las versiones son la última estable al iniciar, fijadas en el repositorio.

| Para qué | Propuesta | Nota |
|---|---|---|
| Entorno | **Node 26** (decidido el 2026-11-15), npm, TypeScript estricto | Verificado ese día en el calendario oficial de Node: la 26 es la versión con soporte extendido vigente desde el 28/10/2026 y tiene soporte hasta abril de 2029. La 22 (la de conmomet) termina en abril de 2027. Next.js pide 20.9 como mínimo. Si en el paso P1 alguna herramienta elegida todavía no funciona con la 26, se frena y se avisa; la alternativa es la 24 (soporte hasta abril de 2028). Subir la versión **no** resuelve el problema de conexión con ARCA (`04`, sección 10.2, punto 19) |
| Framework | Next.js (App Router), salida `standalone` | La salida `standalone` la exige el despliegue (sección 7.2) |
| Base | MySQL 8 | |
| Acceso a datos y migraciones | Drizzle ORM con el driver `mysql2`; `drizzle-kit` solo para **generar** migraciones | Nunca `push` (sección 5.b) |
| Autenticación | Better Auth: Google, email y contraseña, segundo factor | A verificar al ejecutar: adaptador para Drizzle con MySQL |
| Validación de entradas | Zod | Una sola librería para formularios, acciones y configuración |
| Interfaz | Tailwind y shadcn/ui | |
| Montos | Una librería de decimales (decimal.js) en `src/core` | Nunca `number` para dinero |
| Identificadores | Librería `ulid` | |
| Fechas | Se guarda en UTC; la zona horaria del negocio sale de la configuración | Librería de fechas a elegir en la etapa 0 |
| Pruebas unitarias y de integración | Vitest | conmomet usa Jest; para un proyecto nuevo en TypeScript, Vitest es más directo |
| Pruebas de punta a punta | Playwright, en tamaño de celular | |
| Automatización | GitHub Actions | Igual que conmomet (sección 7) |
| Email | **Sin servicio por ahora** (decidido): el código queda preparado detrás de una interfaz y no envía. Propuesta para cuando se contrate: Resend | No hace falta un servidor de correo propio: es un servicio de envío más unos registros en el dominio |
| Lookups | Puntos de consulta livianos para los selectores, sin permiso y con sesión del personal (decidido; ver `etapas/etapa-0-base.md`, sección 5.3.b) | Como en conmomet |
| Registro de errores | Sentry | |
| Captcha | Cloudflare Turnstile | Ya se usa Cloudflare por R2 |
| Imágenes | sharp | |

Se cierran al planificar su etapa, porque la etapa 0 no las usa:

| Para qué | Herramienta | Dónde se decidió |
|---|---|---|
| Texto enriquecido del CMS | Markdown acotado con `react-markdown`, sin editor WYSIWYG | Plan de la etapa 1, W1 (aprobado) |
| Recorte de imágenes | `react-easy-crop` | Plan de la etapa 1, W3 (aprobado) |
| Captura de firma | `signature_pad` | Plan de la etapa 2, K8 (aprobado el 2026-12-02) |
| PDF de consentimientos | `pdf-lib`, generado por el worker con las fuentes estándar | Plan de la etapa 2, K10 (aprobado el 2026-12-02) |
| Generación de QR | `qrcode` | Ya está en el proyecto desde el segundo factor de la etapa 0 |

## 5.d. Pantallas en vivo y cortes de red

> Propuesta de Claude del 2026-11-14, a partir de una consulta del usuario sobre websockets y microcortes de red. **Confirmada por el usuario ese día.** Queda abierto solo si la pantalla de cocina usa SSE o websockets, que se decide en el plan de la entrega 2.

**En la entrega 1 no hay ningún websocket.** Lo que se ve "en vivo" (tablero de aforo, aforo y timers del check-in, espera de un pago con QR) se resuelve **consultando al servidor cada pocos segundos**. Para un microcorte es lo más resistente que hay: cada consulta es independiente, y si una falla, la siguiente trae todo de nuevo.

**En la entrega 2 sí hace falta empuje del servidor**, para la pantalla de cocina (tarea 6.10): una comanda nueva tiene que aparecer enseguida. La técnica todavía no está decidida.

### Reglas para cualquier pantalla en vivo (entrega 1 y entrega 2)

El plan de contingencia del local es trabajar con los celulares y sus datos móviles (`13`), así que los microcortes van a ser frecuentes. Por eso:

1. **Nunca queda desactualizada en silencio.** La pantalla muestra cuándo se actualizó por última vez y, si no logra actualizarse, un aviso visible de **"sin conexión"**. Lo que se ve queda marcado como posiblemente viejo.
2. **Se recupera sola.** Si falla, reintenta con espera creciente (1, 2, 4, 8 segundos, hasta un tope de 30). Cuando vuelve la conexión, o cuando la pestaña vuelve a estar a la vista, **actualiza de inmediato**.
3. **El servidor es la verdad.** Al reconectar, la pantalla vuelve a pedir el **estado completo** de lo que muestra. No confía en haber recibido todos los avisos intermedios.
4. **No trabaja de fondo:** con la pestaña oculta, deja de consultar.
5. **Una acción hecha sin conexión falla con un mensaje claro.** No se guarda para mandarla después (no hay modo sin conexión, `13`). Si la persona reintenta, la clave de doble envío evita que se procese dos veces (`09`, sección 2.8).
6. **Un solo mecanismo para toda la app:** una única pieza que consulta, reintenta y muestra el estado de conexión, y un único indicador visual. Se construye con la primera pantalla en vivo (el tablero de aforo, tarea 4.8) y la usan todas las demás.

**Construida en la etapa 4** (2026-12-08): `useLiveQuery` y `LiveStatus` en `src/ui`; las usan el tablero de reservas y la pantalla final de la reserva web.

### Para la pantalla de cocina (entrega 2)

Propuesta, a decidir en el plan de la entrega 2: **eventos enviados por el servidor (SSE) en lugar de websockets.**

- La pantalla de cocina solo **recibe** novedades; lo que hace el cocinero (marcar una comanda como lista) son acciones comunes. No hace falta un canal de ida y vuelta.
- El navegador **reconecta solo** y le dice al servidor cuál fue el último aviso que recibió, así que parte de lo que pide el punto 2 viene resuelto.
- Pasa mejor por redes y servidores intermedios que un websocket.

Con SSE o con websockets, valen las mismas reglas de arriba, más:

- **Latido:** el servidor manda una señal cada pocos segundos. Si no llega, la pantalla da la conexión por caída aunque el navegador todavía no lo haya notado. Es lo que detecta el corte silencioso.
- **Sincronización al reconectar:** se pide la lista completa de comandas abiertas, no solo las novedades.
- **Respaldo:** si el canal no se sostiene, la pantalla pasa a consultar cada pocos segundos.
- **La comanda impresa sigue existiendo** como respaldo de la pantalla.

## 6. Piezas que van aparte por necesidad técnica

- **Impresión**: un navegador no puede hablar directo con una impresora térmica. Se resuelve con **PrintNode** (un cliente liviano en la PC del local, que recibe los trabajos desde nuestro servidor), detrás de la interfaz `PrintProvider`. Un **agente propio** queda para más adelante y solo si el costo mensual lo justifica.
- **Worker de tareas en segundo plano**: el mismo código, corriendo como un servicio más del proyecto.

## 7. Alojamiento y despliegue (decidido: como conmomet)

Dos ambientes en dos servidores **Railway**:

| Ambiente | Cómo se despliega |
|---|---|
| **Producción** | El deploy a `main` genera una imagen de Docker, que se despliega **manualmente** en Railway |
| **Test** | El push a `develop` se despliega **automáticamente** |

### 7.1. Cómo despliega conmomet (revisado el 2026-11-14)

conmomet tiene **dos repositorios** (API y frontend) que se despliegan por separado, cada uno con el mismo esquema:

| Pieza | Cómo lo hace conmomet |
|---|---|
| Imagen | Un `Dockerfile` de varias etapas sobre `node:22-alpine`. El frontend usa la salida `standalone` de Next y arranca con `node server.js` |
| Producción | Un flujo de **GitHub Actions** que, al subir a la rama principal (o a mano), **construye la imagen y la publica en Docker Hub** con dos etiquetas: `latest` y el identificador del commit. Railway toma esa imagen y el despliegue se dispara **a mano** |
| Test | Railway conectado a la rama `develop` del repositorio: cada subida se despliega **sola** |
| Migraciones | Corren **al arrancar el contenedor** de la API, antes de levantar el servidor |
| Copia de la base | Un flujo programado de GitHub Actions, **todos los días a las 3 de la mañana**: `mysqldump` comprimido, verificación de tamaño, subida a **R2** y borrado de las copias de más de **30 días** |
| Variables | En Railway, por servicio; nada de secretos en la imagen ni en el repositorio |
| Pruebas | Se corren a mano o con un gancho opcional antes de subir; **no** frenan el despliegue |

### 7.2. Cómo se replica en Family Jump (decidido: igual que conmomet, en un solo repositorio)

Family Jump es **un solo repositorio y una sola app**, así que hay **una sola imagen** en lugar de dos.

| Pieza | Family Jump |
|---|---|
| Repositorio | Uno solo en GitHub, con las ramas `main` y `develop` |
| Imagen | **Un `Dockerfile`** de varias etapas sobre `node:26-alpine`, con la salida `standalone` de Next. La misma imagen sirve para **todos los clientes** |
| Servicios en Railway (por ambiente) | **`web`** (la app) y **`worker`** (tareas en segundo plano): **la misma imagen** con distinto comando de arranque. Más la base **MySQL** |
| Producción | Flujo `docker-deploy.yml`: al subir a `main` (o a mano) construye la imagen y la publica en Docker Hub con las etiquetas `latest` y el identificador del commit. El despliegue en Railway se dispara **a mano**, cliente por cliente. Volver atrás es desplegar la etiqueta anterior |
| Test | Railway conectado a `develop`: despliegue **automático**, construyendo desde el mismo `Dockerfile` |
| Pruebas (lo que se suma a conmomet) | Flujo `ci.yml` en cada subida y pedido de integración: lint, tipos, pruebas unitarias, de integración (con una MySQL de servicio) y de punta a punta. El despliegue a test **espera a que pase** (opción "Wait for CI" de Railway) y la imagen de producción solo se construye si pasó |
| Migraciones | Corren **al arrancar `web`**, antes de levantar el servidor, con el migrador de Drizzle (nunca `push`, sección 5.b). El `worker` no migra: espera a que el esquema esté al día |
| Copia de la base | Flujo `daily-backup.yml` igual al de conmomet: diario, a R2 **privado**, 30 días de retención. Con varios clientes, un juego de secretos por cliente (ambientes de GitHub). Se suma la **prueba de restauración** periódica (`14`, sección 8) y una copia antes de cada despliegue con migraciones |
| Archivos | Todo en R2; el contenedor **no guarda nada en disco** |

Reglas que salen de tener una sola imagen para todos los clientes:

- **Nada propio de un cliente se fija al construir la imagen.** No se usan variables `NEXT_PUBLIC_*` para datos de un cliente (dominio, marca, claves públicas): todo lo que cambia entre clientes se lee **al arrancar o en cada pedido**, de las variables de entorno o de la base.
- **La imagen no lleva secretos** y el repositorio de imágenes es **privado**.
- Cada cliente tiene su **proyecto de Railway** con sus servicios, su base y sus variables (generadas por el script de alta de instancia).
- Como el despliegue a producción es manual y por cliente, dos clientes pueden estar un tiempo en versiones distintas; las migraciones compatibles hacia atrás lo permiten.

A verificar al ejecutar la tarea 0.2 (son detalles de las herramientas, no decisiones): el nombre exacto de la opción de Railway para esperar a las pruebas, y la forma vigente de correr el migrador de Drizzle dentro de la imagen `standalone`. Si Railway no pudiera esperar a las pruebas, el despliegue a test lo dispara el propio flujo `ci.yml` cuando termina bien.

Otras implicancias:
- Al correr en contenedores y no en Vercel, el tiempo real (cocina, aforo, comandas) se puede resolver con SSE o websockets propios, sin servicio externo.
- Para replicar para otro cliente alcanza con levantar la misma imagen con otra configuración y otros datos, sin tocar el núcleo.

Reglas de la revisión del 2026-11-14 (ver `14`):
- **Ambiente de test:** cerrado con contraseña y sin indexar; credenciales de prueba de Mercado Pago y homologación de ARCA; los emails se desvían a una casilla de prueba; **nunca datos reales sin anonimizar**.
- **Producción:** copia de la base antes de cada despliegue con migraciones; migraciones compatibles hacia atrás para poder volver a la versión anterior.
- **Cada instancia con sus propios secretos**, generados por el script de alta.
- **Del segundo cliente en adelante** (propuesta de Claude, a decidir cuando llegue): en lugar de un ambiente de test por cliente, alcanzaría con **un test nuestro compartido** más la producción de cada uno. Conviene calcular el costo mensual por instalación (servicios de Railway, R2, PrintNode, email) antes de ponerle precio al producto.

## 8. Particularidades de cada cliente: repo único + configuración en base (decidido)

> Confirmado por el usuario el 2026-11-13, incluidos los matices de abajo.

**Propuesta del usuario:** un solo repositorio, **sin carpetas por cliente**. Una configuración de negocio guardada en la base define el comportamiento de la app. Cada cliente sigue teniendo su instancia y su base; **solo comparten el repositorio que se despliega**.

**Opinión de Claude:** coincido. Es más simple que las carpetas por cliente: un cliente nuevo es configuración y datos, no código, y ningún cambio en el núcleo puede romper código a medida de un cliente. Matices propuestos:

| Qué | Dónde vive | Quién lo maneja |
|---|---|---|
| Módulos habilitados, límites, tema visual, flags de funcionalidad | **Configuración de plataforma** en la base | Nosotros (rol superadmin) |
| Marca (logos, colores, tipografías), textos, precios, horarios, reglas, datos fiscales, textos legales | **Configuración de negocio** en la base; los archivos (logos, fotos) en almacenamiento (R2) | El admin del cliente |
| Secretos e infraestructura (URL de la base, credenciales de Mercado Pago y ARCA, claves de email y WhatsApp) | **Variables de entorno** de cada instancia | Nosotros, en Railway |

Reglas:
- **Mismo esquema en todas las instancias:** las tablas de todos los módulos existen siempre; un módulo apagado solo oculta rutas, menús y tareas. Así hay un único camino de migraciones para todos.
- **Los módulos los prende la plataforma**, no el cliente: es lo que se vende.
- **Web institucional:** un tema más **bloques de secciones configurables** (portada, packs, promos, galería, preguntas frecuentes) que se editan desde el admin.
- **Webs muy a medida:** si un cliente quiere un diseño realmente propio, se hace como un **tema** en código (`themes/`), elegido por configuración. Un tema no es "de un cliente": otro cliente lo puede usar. Es lo único que queda de código específico, y es opcional.
- **Configuración tipada y validada**, no un JSON libre: cada clave con su tipo, su valor por defecto y su validación.
- **Alta de instancia nueva:** un script de setup que crea la base, corre las migraciones, crea el superadmin y carga la configuración inicial.
- La configuración se cachea en memoria y se invalida cuando cambia.

Contras a tener en cuenta: un diseño muy distinto exige escribir un tema, y la tabla de configuración necesita disciplina para no convertirse en un depósito de opciones sueltas.
