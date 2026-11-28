# Etapa 0: base del sistema. Plan de ejecución

> Escrito el 2026-11-14 y ajustado ese día con las definiciones del usuario. **Las decisiones de la sección 2 están todas aprobadas por el usuario** (2026-11-14). El plan está listo para ejecutar cuando existan las cuentas y accesos de `10`, sección 1.c. Baja a detalle las 17 tareas de la etapa 0 de `10-plan-por-etapas.md`, con el formato de su sección 1.c. Ejecuta **Claude Sonnet**.
>
> Lo que viene de decisiones del usuario está en los documentos `00` a `18` y acá solo se referencia. Lo que este plan define por primera vez está listado en la sección 2 para que el usuario lo revise.

## 1. Reglas para quien ejecuta

1. **Leer antes de empezar:** `CLAUDE.md`, este documento completo, y de `02` las secciones 2, 5.b, 5.c, 7.2 y 8; de `09` las secciones 1 y 4; `14` completo; `15` completo; `17`, sección 2.
2. **Un paso por ejecución**, en el orden de la sección 4. No se empieza un paso si el anterior no cumple sus criterios de aceptación.
3. **No se decide nada por cuenta propia.** Si algo no está en este plan, o dos documentos se contradicen, se **frena y se pregunta**. No se agregan librerías, tablas, columnas ni pantallas que no estén acá.
4. **Lo marcado "a verificar"** (sección 3) se consulta en la documentación vigente de la herramienta. Si la forma real difiere de lo escrito acá, se usa la forma real y **se deja anotado** en el cierre del paso. Si el cambio afecta el diseño, se frena y se pregunta.
5. **Definición de terminado** (`10`, sección 1.b): pruebas de lo nuevo escritas en la misma ejecución, toda la suite en verde, permiso declarado en cada acción, celular primero, ayuda al día, cambios de base **solo por migración generada y versionada** (nunca `push`).
6. **Código en inglés; interfaz en español rioplatense.** Sin librería de traducciones: los textos van en español en los componentes.
7. **Nunca** un secreto en el repositorio, ni datos reales en pruebas o en el ambiente de test.
8. **Nada propio de un cliente** en el código ni fijado al construir la imagen: sin `NEXT_PUBLIC_*` por cliente (`02`, sección 7.2).
9. **Ramas y versiones con los comandos del proyecto** (`.claude/commands/`, iguales a los de conmomet): `/feature-start <nombre>` crea la rama del paso desde `develop`, `/feature-finish <nombre>` la integra a `develop`, y `/release` pasa `develop` a `main` con su versión y su etiqueta. Trabajan **solo en local**: subir los cambios lo hace siempre el usuario.
10. **Un solo componente para cada cosa** (sección 5.4): no se arma un buscador, un filtro, un selector ni un diálogo propio en una pantalla.
11. Cada paso termina con un **resumen**: qué se hizo, qué quedó anotado como "a verificar" resuelto, y cuánto tiempo llevó (para la calibración).

## 2. Decisiones de este plan

### 2.1. Definidas por el usuario (2026-11-14)

| # | Decisión |
|---|---|
| U1 | **El dispositivo enrolado es el "usuario genérico del local"** (un puesto): muestra solo lo necesario para operar. Quien hace cada cosa se identifica **con su PIN**, aunque no sea quien venía operando (por ejemplo, para abrir una caja). Los administradores ingresan **en otro dispositivo**, con su usuario, para ver reportes y datos sensibles. Una sesión iniciada con Google nunca da acceso interno |
| U2 | **Superadmin por variables de entorno:** un email y una contraseña. Es quien después crea cada usuario con su rol |
| U3 | **Registro de feriados como en conmomet** (fecha y nombre). Después de desarrollar se hace una **carga inicial**, y siempre se puede editar desde la administración, porque los feriados se mueven o aparecen nuevos |
| U4 | **Un feriado puede tener su propio horario** |
| U5 | **Una rama por paso**, con los comandos `/feature-start`, `/feature-finish` y `/release`, replicados de conmomet |
| U6 | **Email: queda preparado pero todavía no funciona**, porque no hay servicio de email contratado. Nada de la etapa 0 puede depender de que un email llegue |
| U7 | **Un solo componente para cada cosa** (buscador, filtros, selectores): mismo aspecto y mismo funcionamiento en todos lados |
| U8 | **Lookups:** puntos de consulta livianos, **sin permisos**, para llenar los selectores de toda la app |
| U9 | **Auditoría mínima en toda la base:** cualquier tabla lleva `created_at`, `updated_at`, `created_by` y `updated_by`. La auditoría más profunda queda para más adelante. El **registro de acciones sensibles** (`audit_log`, P12) **se mantiene** en esta etapa, acotado a permisos y roles, autorizaciones con PIN y configuración |
| U10 | **Node 26** en lugar de Node 22 (2026-11-15) |

### 2.2. Propuestas de Claude, aprobadas por el usuario (2026-11-14)

| # | Decisión de este plan | Por qué |
|---|---|---|
| D1 | Las **herramientas** de `02`, sección 5.c, más: `papaparse` (CSV), `exceljs` (planillas), `react-markdown` (ayuda), cliente S3 de AWS para R2, `crypto.scrypt` de Node para el hash del PIN | Sonnet necesita la herramienta exacta |
| D2 | **Direcciones:** el sistema interno vive en `/admin`; las páginas del cliente tienen direcciones en español (`/ingresar`, `/crear-cuenta`, `/cuenta`) | La dirección es interfaz |
| D4 | Cada permiso declara si **se puede usar en un puesto con PIN**. Los de administración (personal y roles, dispositivos, configuración, auditoría) exigen ingresar con usuario y contraseña. Es la forma de cumplir U1 | `14`, sección 2.3 |
| D5 | **Valores iniciales de seguridad**, todos configurables: PIN de 4 a 6 dígitos; 5 intentos fallidos bloquean a la persona 15 minutos; 15 fallidos en 15 minutos bloquean el puesto 15 minutos; el operador activo de un puesto se cierra a los 5 minutos sin uso; sesión con contraseña de 12 horas, 30 minutos sin uso; contraseña de 10 caracteres como mínimo | Hacen falta números concretos |
| D6 | **Dos usuarios de base:** uno dueño del esquema, que solo usan las migraciones, y otro para la app, sin permiso de borrar ni modificar las tablas de dinero y de auditoría | `14`, sección 8 |
| D7 | **Permisos de la etapa 0:** `staff.manage`, `devices.manage`, `settings.manage`, `audit.view`. El encargado recibe por defecto solo `devices.manage`; el admin, los cuatro | `15`, sección 7 |
| D8 | **Feriados separados de los horarios:** una tabla `holidays` (fecha y nombre, como conmomet) y, aparte, las excepciones de horario por sede. La pantalla los muestra juntos. Sonnet **no carga fechas de feriados**: la carga inicial la hacemos nosotros con el importador | Baja U3 y U4 al modelo |
| D9 | En un puesto **sin operador activo** solo se ve la pantalla para elegir quién opera. Nada con datos de clientes | Datos de menores (`14`, sección 4) |
| D10 | **Monitor externo de disponibilidad:** queda **sin elegir** (no frena la ejecución). Este plan deja listo el punto de control (`/api/health`); el servicio que lo consulta lo elige el usuario más adelante | No es parte del código |
| D12 | Las **tablas con valores fijos** (estados, tipos) usan texto corto validado en el código, no el tipo ENUM de MySQL | Agregar un valor no obliga a alterar la tabla |
| D13 | El superadmin creado por variables de entorno tiene que **cambiar la contraseña y configurar el segundo factor** en su primer ingreso. La variable solo sirve para crearlo: cambiarla después no cambia la contraseña | La contraseña estuvo escrita en la configuración del servidor |
| D14 | **Sin servicio de email**, en producción queda apagado lo que depende de un email: crear cuenta de cliente con email y contraseña (queda solo Google), recuperar contraseña y la invitación del personal por enlace. El personal se da de alta con una **contraseña temporal** | Consecuencia de U6 |
| D15 | Los **lookups exigen sesión del personal**, aunque no pidan permiso, y devuelven solo identificador y nombre. Nunca datos de clientes, de menores ni de dinero | Compatibiliza U8 con `14` |

### 2.3. Sumado después y confirmado por el usuario (2026-11-14)

| # | Decisión | Por qué |
|---|---|---|
| D16 | **Transacciones y operaciones a medias** (`09`, sección 2.8): toda acción que escribe más de una cosa lo hace en una sola transacción; nada de llamar a un servicio externo adentro; los formularios sensibles llevan una clave única para que un doble toque no se procese dos veces | Pedido del usuario del 2026-11-14 |

## 3. A verificar en la documentación vigente

No son decisiones: son detalles de herramientas que pueden haber cambiado.

1. **Better Auth:** adaptador para Drizzle con MySQL; cómo generar su esquema; cómo usar nombres de tabla en plural y ULID como identificador; campos adicionales en el usuario; ingreso con Google; verificación de email por código; segundo factor por aplicación con códigos de respaldo; límite de intentos propio.
2. **Drizzle:** comando para generar migraciones, forma de correr el migrador desde un script dentro de la imagen, y cómo detectar que el esquema del código y las migraciones no coinciden.
3. **Next.js:** salida `standalone`, cabeceras de seguridad y política de contenido con `nonce`, forma vigente del middleware.
4. **Railway:** opción para que el despliegue desde `develop` espere a las pruebas, comando de arranque por servicio, control de salud.
5. **MySQL 8:** `SELECT … FOR UPDATE SKIP LOCKED` (cola de tareas) y la comparación `utf8mb4_0900_ai_ci`.
6. **Node 26:** que las herramientas elegidas (Next.js, Drizzle, Better Auth, sharp, Vitest, Playwright, Sentry) lo soporten. Es la versión con soporte extendido desde el 28/10/2026, así que alguna puede venir atrasada.

## 4. Orden de ejecución

Algunas tareas se parten en dos porque dependen de otras. El tamaño es el de `10`.

El ingreso del personal recién existe en P15. Hasta entonces, las pantallas de P12, P13 y P14 se validan con **pruebas automáticas**; el recorrido a mano de esas pantallas se hace al terminar P15.

| Paso | Tarea | Qué | Tamaño |
|---|---|---|---|
| P1 | 0.1 | Repositorio y estructura | M |
| P2 | 0.11 (parte 1) | Pruebas unitarias y de integración, y flujo `ci.yml` | L (con P5) |
| P3 | 0.2 | Imagen, despliegue y variables | M |
| P4 | 0.7 | Design system y marcos de pantalla | L |
| P5 | 0.11 (parte 2) | Pruebas de punta a punta | — |
| P6 | 0.13 | Cola de tareas y worker | M |
| P7 | 0.5 (parte 1) | Motor de configuración y módulos | M (con P17) |
| P8 | 0.12 | Email y registro de notificaciones | M |
| P9 | 0.3 | Ingreso de clientes y superadmin | L |
| P10 | 0.15 | Base de seguridad: `authorize`, acciones, límites, cabeceras | M |
| P11 | 0.9 | Almacenamiento en R2 e imágenes | M |
| P12 | 0.8 | Auditoría e importaciones | M |
| P13 | 0.6 | Sedes, horarios, feriados y días especiales | M |
| P14 | 0.4 | Roles y permisos | L |
| P15 | 0.16 | Ingreso del personal, puestos, PIN y autorización en el momento | L |
| P16 | 0.17 | Centro de ayuda | S |
| P17 | 0.5 (parte 2) | Pantallas de configuración | — |
| P18 | 0.14 | Backups, errores, salud y alertas | M |
| P19 | 0.10 | Alta de instancia y datos iniciales | S |
| P20 | Cierre | Revisión de seguridad, suite completa y calibración | — |

## 5. Convenciones comunes

### 5.1. Carpetas

```
src/core/                 lógica pura; NO importa next, react ni src/ui
  db/schema/              esquema Drizzle, un archivo por grupo de tablas
  db/client.ts            conexión
  env.ts                  variables de entorno validadas
  ids.ts  money.ts  dates.ts
  settings/  modules/  auth/  audit/  jobs/  email/  storage/  imports/  hours/
  providers/              interfaces de proveedores externos y sus dobles de prueba
src/modules/<módulo>/     actions/ (acciones del servidor)  components/  queries/
src/modules/_shared/      action.ts (defineAction), errores, utilidades de formularios
src/ui/                   componentes del design system y tokens
src/app/                  rutas: (public)/  (customer)/  admin/  api/
src/content/help/         un Markdown por tema + index.ts
src/worker/               entrada del worker
drizzle/                  migraciones generadas (versionadas)
scripts/                  migrate, setup-instance, comprobaciones
tests/                    integration/  e2e/  helpers/  fixtures/
docs/operacion/           instructivos de despliegue y de alta de instancia
```

Una regla de lint impide que `src/core` importe de Next, de React o de `src/ui`, y que un módulo importe archivos internos de otro.

### 5.2. Base de datos

- Clave primaria `id CHAR(26)`, ASCII con comparación binaria, ULID generado en el código (`src/core/ids.ts`).
- **Toda tabla lleva las cuatro columnas de auditoría (U9):** `created_at` y `updated_at` (`DATETIME(3)`, UTC), y `created_by` y `updated_by` (`CHAR(26)`, nulos). Las que se archivan, además `archived_at`.
  - `created_by` y `updated_by` guardan **quién actuó**: el `id` de la persona del personal (`staff_members`) o, si fue un cliente o el superadmin, el `id` de su usuario (`users`). Como los ULID no se repiten entre tablas, el identificador alcanza para saber quién fue. **Vacío significa "el sistema"**: una tarea, un aviso de pago, una migración. No llevan clave foránea.
  - Se definen **una sola vez** (`src/core/db/columns.ts`) y se suman a cada tabla. Las completa la capa de datos con quien está actuando; ninguna acción las escribe a mano.
  - **Donde este plan lista las columnas de una tabla y dice `created_at`, `updated_at`, se entiende que lleva las cuatro.** Las columnas propias que significaban lo mismo se reemplazan por las estándar: `granted_by` y `enrolled_by` pasan a ser `created_by`; el `updated_by` de `settings` y el `created_by` de `import_jobs` son los estándar.
  - **Excepciones**, en una lista explícita en el código, cada una con su motivo: las tablas de la librería de ingreso (`users`, `sessions`, `accounts`, `verifications`, segundo factor) y las técnicas (`jobs`, `rate_limit_counters`, `idempotency_keys`, `service_heartbeats`, `permission_defaults_applied`, `staff_sessions`, `action_approvals`, `notifications_log`, `audit_log`). Estas llevan sus fechas y sus propios campos de actor donde hace falta.
- Textos en `utf8mb4` con comparación `utf8mb4_0900_ai_ci` (ignora mayúsculas y acentos).
- Estados y tipos: `VARCHAR(30)` validado con Zod en el código (D12).
- Montos `DECIMAL(12,2)`; en el código, siempre con la librería de decimales, nunca `number`.
- Claves foráneas declaradas, con índice. Sin borrado en cascada.
- Nombres de tablas y columnas en inglés, `snake_case`.

### 5.3. Acciones del servidor

Toda acción se crea con `defineAction` (P10). No hay acciones escritas a mano. Cada una declara:

- **Acceso:** `staff` con su permiso, `customer` (sesión de cliente) o `public` (con su límite de pedidos).
- Si es una acción de puesto que **pide el PIN en el momento** (U1), lo declara: la acción queda a nombre de quien ingresó el PIN.
- **Entrada:** un esquema Zod.
- **Resultado:** `{ ok: true, data }` o `{ ok: false, code, message }`, con el mensaje en español para mostrar. Nunca se devuelve un error interno ni un rastro de pila.

### 5.3.b. Lookups (U8)

- Un lookup es un punto de consulta **solo de lectura** para llenar un selector: `GET /api/lookups/<clave>`.
- Cada uno se define con `defineLookup` en `src/core/lookups/`: su clave, su módulo (si lo tiene), su consulta y los campos que devuelve.
- **No pide permiso**, para que un selector no obligue a darle a alguien el permiso de administrar esa entidad. **Sí pide sesión del personal** (D15).
- Devuelve solo **identificador y nombre**, más algún campo corto si el selector lo necesita. Admite búsqueda por texto y un límite de resultados.
- Puede aplicar reglas de negocio: el de roles devuelve solo los que **quien consulta puede asignar**, como en conmomet.
- **Nunca** es un lookup: clientes, participantes, datos de contacto, montos, ni nada que tenga pantalla propia con permiso.
- Si su módulo está apagado, devuelve vacío.

### 5.4. Pantallas

- Se diseñan para **360 px de ancho** primero; después tablet y escritorio.
- Pocas cosas por pantalla, tarjetas antes que tablas, una acción principal clara (`00`, sección 5).
- Toda pantalla del sistema interno tiene **título, botón de ayuda** (abre su tema) y estados de carga, vacío y error.
- **Un solo componente para cada cosa** (U7). Buscador, panel de filtros, selector, selector con datos de un lookup, lista, paginado, diálogo, confirmación, campo de fecha, campo de monto y teclado de PIN existen **una sola vez**, en `src/ui`, y todas las pantallas usan ese. Si a un componente le falta algo, se mejora el componente, no se arma otro. Las piezas básicas de shadcn/ui solo se pueden importar dentro de `src/ui`: lo controla una regla de lint.

## 6. Pasos

### P1. Repositorio y estructura (0.1)

- **Node 26** (decidido el 2026-11-15): el proyecto fija la versión en `package.json` (`engines`) y en `.nvmrc`, y los flujos de GitHub usan la misma. Si alguna herramienta de este plan no funciona con Node 26, **se frena y se avisa** antes de seguir; no se cambia de versión por cuenta propia.
- **Entra:** proyecto Next (App Router, TypeScript estricto), Tailwind, estructura de carpetas de 5.1, lint y formato, regla de lint de `src/core`, Drizzle configurado contra MySQL 8 con una primera migración vacía de control, `src/core/env.ts`, `ids.ts`, `money.ts`, `dates.ts`, `src/core/db/columns.ts` (identificador y las cuatro columnas de auditoría, U9), `README` de desarrollo, `.env.example`.
- **MySQL local (decidido por el usuario el 2026-11-28):** la base de desarrollo es una MySQL instalada en `localhost`; **no se usa Docker ni `docker-compose.yml`** en el repositorio. El `README` explica cómo crear la base y el usuario.
- **No entra:** autenticación, pantallas reales, despliegue.
- **Comandos del proyecto** (`package.json`): `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:unit`, `test:integration`, `test:e2e`, `db:generate` (genera la migración), `db:migrate` (la aplica), `db:check` (falla si el esquema y las migraciones no coinciden). **No existe un comando de `push`.**
- **`env.ts`:** valida con Zod todas las variables al arrancar y corta con un mensaje claro si falta alguna. Es el único lugar que lee `process.env`.
- **`money.ts`:** suma, resta, multiplica, porcentaje y redondeo a dos decimales sobre la librería de decimales; conversión desde y hacia el texto que guarda la base.
- **`dates.ts`:** ahora en UTC, conversión a la zona de una sede y "fecha de negocio" de un instante.
- **Aceptación:** `npm run dev` levanta una página de inicio provisoria; `lint`, `typecheck` y `build` pasan; `db:migrate` crea la base local; un archivo de `src/core` que importe `next` hace fallar el lint.
- **Pruebas:** unitarias de `ids`, `money` (redondeos, porcentajes, nunca coma flotante) y `dates` (una venta de las 22:00 de Buenos Aires cae en la fecha de negocio correcta).
- **Ayuda:** ninguna.

### P2. Pruebas, parte 1 (0.11)

- **Entra:** Vitest con dos proyectos: `unit` (sin base) e `integration` (contra una MySQL real). Ayudantes en `tests/helpers/`: crear la base de pruebas **corriendo todas las migraciones**, vaciar tablas entre pruebas, fábricas de datos. Flujo `.github/workflows/ci.yml`.
- **`ci.yml`:** corre en cada pedido de integración y en cada subida a `develop` y `main`. Trabajos: lint y tipos; unitarias; integración (con MySQL 8 como servicio); `db:check`; y, desde P5, punta a punta. Si uno falla, el flujo falla.
- **Pruebas estructurales** (se crean acá y crecen con los pasos siguientes):
  - Esquema y migraciones coinciden (`db:check`).
  - Toda tabla del esquema tiene las cuatro columnas de auditoría, salvo las de la lista de excepciones (U9).
  - El índice de la ayuda es válido (se completa en P16).
  - Toda acción del servidor está hecha con `defineAction` (se completa en P10).
- **Dobles de prueba:** carpeta `src/core/providers/` con la convención: cada proveedor externo tiene su interfaz, su implementación real y su doble (`fake`). Las pruebas nunca llaman a un servicio externo.
- **Aceptación:** `npm test` corre unitarias e integración en local; el flujo corre en GitHub y falla si se rompe una prueba; una prueba de integración de ejemplo inserta y lee una fila.
- **Ayuda:** ninguna.

### P3. Imagen, despliegue y variables (0.2)

Sigue `02`, sección 7.2.

- **Archivos:** `Dockerfile` de varias etapas sobre `node:26-alpine` con salida `standalone`; `.dockerignore`; `scripts/migrate.ts`; `.github/workflows/docker-deploy.yml`; `src/app/api/health/route.ts`; `docs/operacion/despliegue.md`.
- **Imagen única** con dos comandos de arranque: `web` (corre las migraciones pendientes y después levanta el servidor) y `worker` (espera a que el esquema esté al día y arranca; el worker real llega en P6). El script de migración y la entrada del worker se **empaquetan en la etapa de construcción**, porque la imagen final no trae dependencias de desarrollo.
- **`docker-deploy.yml`:** se dispara cuando `ci.yml` termina bien en `main`, o a mano. Construye la imagen y la publica en Docker Hub con las etiquetas `latest` y el identificador del commit. El despliegue a producción es **manual** en Railway.
- **Test:** Railway conectado a `develop`, construyendo desde el mismo `Dockerfile`, esperando a `ci.yml`.
- **`/api/health`:** responde bien si la app conecta a la base y no hay migraciones pendientes. No devuelve datos.
- **Ambiente de test protegido** (variable `APP_ENV=test`): toda la app pide usuario y contraseña de acceso (`TEST_ACCESS_USER`, `TEST_ACCESS_PASSWORD`) y responde con la cabecera que impide indexar.
- **Variables:** ver sección 7. La app usa `DATABASE_URL` y el script de migración, `MIGRATION_DATABASE_URL`; hasta P19 las dos pueden apuntar al mismo usuario de base.
- **`despliegue.md`:** paso a paso de un despliegue a producción, incluida la copia previa cuando hay migraciones y cómo volver a la imagen anterior.
- **Aceptación:** la imagen se construye en local y levanta; con `APP_ENV=test` sin credenciales devuelve "no autorizado"; el ambiente de test queda desplegado desde `develop`; una imagen publicada desde `main` se despliega a mano en producción.
- **Pruebas:** integración de `/api/health`; unitaria del control de acceso del ambiente de test.
- **Ayuda:** ninguna (el instructivo es para nosotros).

### P4. Design system y marcos de pantalla (0.7)

- **Entra:** shadcn/ui sobre Tailwind; **tokens** como variables de CSS (colores de marca, fondo, texto, bordes, radios, tipografías) con valores por defecto neutros; el tema se aplica **al servir la página**, leyendo la marca de la configuración (P7), no al construir.
- **Componentes de `src/ui`** (los únicos que usan las pantallas, U7): botón, campo de texto, casilla, interruptor, campo con etiqueta y error, campo de fecha, campo de monto, tarjeta, lista de tarjetas con paginado, diálogo, panel inferior (celular), aviso emergente, confirmación, estado vacío, estado de carga, encabezado de página (título, acción principal, botón de ayuda), teclado numérico para PIN, etiqueta de estado, pestañas, y la **línea de auditoría** ("Creado por … el …; última modificación por … el …"), que se muestra al pie de cada ficha.
- **Componentes de listados, definidos una sola vez:** `SearchBar` (buscador), `ListFilters` (panel de filtros, con "limpiar filtros"), `FilterSelect` (un filtro), `Select` (selector simple) y `LookupSelect` (selector que se llena desde un lookup, con búsqueda). Toda lista del sistema usa `SearchBar` y `ListFilters`; todo selector de datos usa `LookupSelect`.
- **Regla de lint:** las piezas básicas de shadcn/ui solo se importan dentro de `src/ui`.
- **Marcos:**
  - Sistema interno (`/admin`): en celular, barra inferior con hasta cinco secciones y un menú "Más"; en escritorio, barra lateral. El menú se arma con los permisos de quien opera (desde P14).
  - Páginas del cliente: cabecera simple con la marca; el diseño final llega en la etapa 1.
  - Pantallas de ingreso: una sola columna, un botón principal.
- **Página de muestra** `/admin/_ui` con todos los componentes, solo en desarrollo.
- **No entra:** identidad visual del cliente ni diseño de la web pública (tareas 1.1 y 1.2).
- **Aceptación:** una pantalla que importa una pieza básica en lugar del componente de `src/ui` hace fallar el lint; todos los componentes se ven y se usan bien a 360 px, 768 px y 1280 px; cambiar los colores de marca cambia la app sin reconstruir; contraste suficiente para leer al sol en una tablet de recepción.
- **Pruebas:** unitarias de los componentes con lógica (teclado de PIN, campo con error, confirmación).
- **Ayuda:** ninguna.

### P5. Pruebas, parte 2 (0.11)

- **Entra:** Playwright con dos proyectos: **celular** (el principal) y escritorio. Corre contra la app construida, con base de pruebas y proveedores de prueba. Se suma a `ci.yml`.
- **Primera prueba:** abrir la página de inicio provisoria y la página de muestra de componentes en tamaño de celular.
- **Convención:** cada paso posterior que suma un flujo crítico suma su prueba de punta a punta. En la etapa 0: ingreso de cliente (P9), ingreso del personal con segundo factor y con PIN (P15), y alta de una persona con su rol (P14).
- **Aceptación:** `npm run test:e2e` corre en local y en GitHub.

### P6. Cola de tareas y worker (0.13)

- **Tabla `jobs`:**

| Columna | Tipo | Nota |
|---|---|---|
| `id` | CHAR(26) | |
| `type` | VARCHAR(60) | |
| `payload` | JSON | |
| `status` | VARCHAR(30) | `pending`, `running`, `done`, `failed`, `dead` |
| `attempts` | INT | por defecto 0 |
| `max_attempts` | INT | por defecto 5 |
| `run_at` | DATETIME(3) | cuándo puede correr |
| `locked_at`, `locked_by` | DATETIME(3), VARCHAR(60) | nulos |
| `last_error` | TEXT | nulo |
| `dedupe_key` | VARCHAR(120) | nulo, único |
| `created_at`, `updated_at` | DATETIME(3) | |

  Índice por (`status`, `run_at`).

- **`src/core/jobs/`:** `registerJobHandler(type, schema, handler)`, `enqueue(type, payload, { runAt, dedupeKey })` (acepta una transacción, para encolar junto con el cambio que la origina), y el ciclo del worker.
- **Reglas:**
  - El worker toma tareas con bloqueo de fila salteando las ya tomadas, de a una por vez por proceso.
  - Si falla, reintenta con espera creciente: 1 min, 5 min, 15 min, 1 h, 6 h. Agotados los intentos queda `dead` y se registra el error.
  - Una tarea `running` hace más de 10 minutos vuelve a `pending`.
  - Una tarea con la misma `dedupe_key` no se encola dos veces.
  - Las tareas tienen que poder correr dos veces sin daño.
  - **Tareas programadas:** una lista en el código (tipo e intervalo); el worker las encola con una `dedupe_key` que incluye el horario, para que no se dupliquen.
  - Al recibir la señal de apagado, termina la tarea en curso y sale.
- **Tareas de la etapa 0:** `jobs.cleanup` (borra las `done` de más de 14 días), `system.heartbeat` (P18).
- **`src/worker/index.ts`:** entrada del servicio `worker`.
- **No entra:** pantalla para ver la cola (los errores van al registro de errores, P18).
- **Aceptación:** una tarea encolada se ejecuta; una que falla se reintenta y termina `dead`; dos workers no ejecutan la misma tarea.
- **Pruebas:** integración de cada regla de arriba, incluida la de dos workers a la vez.
- **Ayuda:** ninguna.

### P7. Configuración y módulos, parte 1 (0.5)

- **Tabla `settings`:** `id`, `scope` (`platform`, `business`), `key` VARCHAR(100), `value` JSON, `updated_by` (nulo), `created_at`, `updated_at`. Único por (`scope`, `key`).
- **`src/core/settings/`:** un registro en el código donde cada clave se define con su ámbito, su esquema Zod, su **valor por defecto**, su nombre y su descripción en español. `getSetting(key)` devuelve el valor guardado o el por defecto; `setSetting(key, value, actor)` valida contra el esquema y guarda. No existen claves fuera del registro.
- **Caché:** en memoria, por proceso, con vencimiento a los 30 segundos y borrado inmediato en el proceso que escribe.
- **`src/core/modules/`:** lista de módulos en el código e `isModuleEnabled(key)`, que lee `platform.modules`. Módulos: `bookings`, `consents`, `checkin`, `cash`, `billing`, `events`, `groups`, `gift_cards`, `cms`, `incidents`, `gastronomy`, `inventory`. Personal, configuración, auditoría y ayuda no son módulos: están siempre.
- **Claves de la etapa 0:**

| Ámbito | Clave | Contenido | Por defecto |
|---|---|---|---|
| `platform` | `modules` | Lista de módulos prendidos | vacía |
| `platform` | `theme` | Nombre del tema | `default` |
| `business` | `identity` | Nombre comercial | "Mi negocio" |
| `business` | `brand` | Logo (clave del archivo), colores primario y secundario | colores neutros |
| `business` | `contact` | Teléfono, WhatsApp, email, dirección | vacío |
| `business` | `social` | Instagram, Facebook, TikTok | vacío |
| `business` | `security` | Los valores de D5 | los de D5 |

- **Aceptación:** leer una clave sin fila devuelve su valor por defecto; guardar un valor que no cumple el esquema falla; apagar un módulo cambia `isModuleEnabled`.
- **Pruebas:** unitarias del registro y la validación; integración de lectura, escritura y caché.
- **Ayuda:** se escribe en P17, con las pantallas.

### P8. Email y registro de notificaciones (0.12)

- **Tabla `notifications_log`:** `id`, `channel` (`email`), `template`, `recipient`, `original_recipient` (nulo; se usa cuando el envío se desvió), `subject`, `related_type`, `related_id` (nulos), `status` (`queued`, `sent`, `failed`, `skipped`), `provider_message_id`, `error` (nulos), `sent_at`, `created_at`, `updated_at`. Índices por `related_type` + `related_id` y por `created_at`.
- **Estado del email (U6):** hoy no hay servicio de email. Este paso deja todo **preparado**: el día que se contrate uno, se configura y empieza a funcionar sin tocar el código.
- **`src/core/email/`:** interfaz `EmailProvider` (`send`), tres implementaciones elegidas por la variable `EMAIL_PROVIDER`: `none` (por defecto: no envía), `resend`, y el doble de prueba que guarda los envíos en memoria; plantillas y `sendEmail(template, to, data, related?)`. `isEmailEnabled()` dice si hay un proveedor real.
- **Reglas:**
  - `sendEmail` crea la fila en `notifications_log` y encola la tarea `email.send`; la tarea arma el email, lo envía y actualiza la fila.
  - El registro **no guarda** el contenido ni códigos: solo plantilla, destinatario, asunto y estado.
  - Con `APP_ENV=test`, todo email se envía a `TEST_EMAIL_REDIRECT` y el destinatario original queda en `original_recipient`.
  - Con `EMAIL_PROVIDER=none`, el email **no se envía** y la fila queda con estado `skipped`. Fuera de producción, además, el contenido se muestra en el registro del servidor, para poder probar los flujos.
  - **Ninguna función puede dar por hecho que el email llega.** Lo que depende de un email consulta `isEmailEnabled()` y, si no hay proveedor, se apaga con un aviso claro (D14).
  - Cada plantilla es una función que devuelve asunto, HTML y texto plano, sobre un marco común con el nombre y el logo del negocio (de la configuración).
- **Plantillas de la etapa 0:** código de verificación de email, recuperación de contraseña, email de prueba.
- **Aceptación:** sin proveedor, un envío queda registrado como `skipped` y nada falla; con el doble de prueba, el envío queda registrado como enviado. La prueba con un proveedor real se hace cuando exista el servicio.
- **Pruebas:** unitarias de cada plantilla; integración del envío con el doble, del desvío en test, del registro de un fallo y del caso sin proveedor.
- **Ayuda:** ninguna.

### P9. Ingreso de clientes y superadmin (0.3)

- **Entra:** Better Auth con el adaptador de Drizzle. Tablas `users`, `sessions`, `accounts`, `verifications` y la del segundo factor, con ULID. Campos propios en `users`: `is_superadmin` (falso por defecto; **nunca** se puede fijar desde un formulario) y `status` (`active`, `disabled`).
- **Flujos del cliente:**
  - **Continuar con Google:** un toque. Es el botón principal.
  - **Crear usuario** con nombre, email y contraseña (mínimo 10 caracteres). Se envía un **código de 6 dígitos** al email (vale 10 minutos, 5 intentos). Hasta verificar, la cuenta no accede a nada. **Sin servicio de email, en producción este camino y la recuperación de contraseña quedan ocultos** y solo se ofrece Google (D14); fuera de producción funcionan, leyendo el código del registro del servidor.
  - **Ingresar** con email y contraseña.
  - **Recuperar contraseña** por email. El mensaje es siempre el mismo, exista o no la cuenta.
  - Si alguien entra con Google y ya existe una cuenta con ese email verificado, se usa la misma cuenta.
- **Pantallas:** `/ingresar`, `/crear-cuenta`, `/verificar-email`, `/recuperar-clave`, `/cuenta` (provisoria: nombre, email y cerrar sesión; el portal real llega en la etapa 2).
- **Reglas** (`14`, sección 2.1):
  - Una cuenta de cliente **nunca** da acceso a `/admin`.
  - No hay vínculo automático entre una cuenta de cliente y una ficha del personal, aunque el email coincida.
  - Cookies de sesión `httpOnly`, seguras, con la clave propia de la instancia.
- **Superadmin (U2):** existe como usuario con `is_superadmin`. Se crea **al arrancar**, a partir de `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`, **solo si todavía no hay ningún superadmin**. Si ya existe, las variables no cambian nada (D13). Su ingreso, el cambio obligatorio de contraseña y su segundo factor se construyen en P15.
- **No entra:** ficha de cliente, hijos, vínculo por DNI (etapa 2).
- **Aceptación:** los cuatro flujos funcionan en celular; una cuenta sin verificar no entra a `/cuenta`; una cuenta de cliente que abre `/admin` es rechazada.
- **Pruebas:** integración de alta, verificación (código correcto, incorrecto, vencido, intentos agotados), ingreso y recuperación; que `is_superadmin` no se puede fijar por entrada; que el superadmin se crea una sola vez y que cambiar la variable no cambia su contraseña; que sin proveedor de email en producción el alta con email no se ofrece; punta a punta del alta con email y del ingreso, con Google simulado.
- **Ayuda:** las preguntas "cómo entrar con Google" y "cómo crear un usuario" se anotan para la página de preguntas frecuentes (tarea 1.9).

### P10. Base de seguridad (0.15)

- **Catálogo de permisos** (`src/core/auth/permissions.ts`): cada permiso se define con `key`, grupo, nombre y descripción en español, módulo (opcional), si lleva valor (tope), si se puede usar con PIN (D4) y qué roles de sistema lo reciben por defecto. En este paso se cargan los cuatro de D7.
- **`authorize(ctx, permission, { locationId? })`** (`src/core/auth/authorize.ts`). Rechaza si:
  1. No hay sesión del personal vigente.
  2. El módulo del permiso está apagado.
  3. La persona no tiene el permiso (rol más extras). El superadmin tiene todos.
  4. La sesión es con PIN y el permiso no lo admite.
  5. Se indicó una sede y la persona no trabaja en ella.

  Hasta P14 y P15 la resolución de la sesión y de los permisos se apoya en interfaces que esos pasos implementan; en este paso se prueba con implementaciones de prueba.
- **`defineAction`** (`src/modules/_shared/action.ts`): única forma de crear una acción del servidor. Recibe el acceso (5.3), el esquema de entrada y la función. Se encarga de: resolver la sesión y dejar establecido **quién actúa** para que la capa de datos complete `created_by` y `updated_by` (U9), llamar a `authorize`, validar la entrada, aplicar el límite de pedidos, y convertir cualquier error en un resultado sin datos internos.
- **Transacciones (D16):** `withTransaction(fn)` en `src/core/db/`. Es la **única** forma de abrir una transacción. Si la base detecta un bloqueo cruzado, la reintenta hasta tres veces. `defineAction` puede declarar que la acción es transaccional y le entrega la transacción a la función. Adentro de una transacción **no se llama a ningún servicio externo** (pagos, facturación, impresión, email, almacenamiento): los efectos se encolan con `enqueue`, que acepta la transacción (P6).
- **Doble envío (D16):** tabla `idempotency_keys` (`key` VARCHAR(64), `action` VARCHAR(80), `actor`, `result` JSON, `created_at`; clave primaria por `key` y `action`). Una acción declarada idempotente recibe del formulario una clave generada al abrirlo; si la clave ya existe, devuelve el resultado guardado y no ejecuta de nuevo. Las claves viejas se borran con una tarea programada.
- **Límite de pedidos:** tabla `rate_limit_counters` (`key` VARCHAR(190), `window_start` DATETIME, `count` INT; clave primaria por `key` y `window_start`) y `rateLimit(key, { limit, windowSeconds })`. Se identifica por dirección IP y, cuando aplica, por email o persona. Límites iniciales: ingreso, 10 cada 15 minutos por IP y email; alta de cuenta, 5 por hora por IP; recuperación de contraseña, 3 por hora por email. Se aplican en este paso a los flujos de P9. Tarea programada `rate_limits.cleanup`.
- **Cabeceras:** transporte seguro obligatorio, sin detección de tipo, política de referencia estricta, prohibido incrustar la app en otro sitio, permisos del navegador al mínimo y política de contenido con `nonce`.
- **Lookups** (sección 5.3.b): `defineLookup`, la ruta `GET /api/lookups/[key]` y la regla de sesión. En la etapa 0 se crean: `roles` (los que quien consulta puede asignar; se completa en P14), `locations` (sedes activas; P13), `staff-members` (identificador y nombre de las personas activas de las sedes de quien consulta; P14) y `holidays` (P13).
- **Rutas de `src/app/api/`:** solo las de una lista permitida en el código (autenticación, salud, lookups y, más adelante, avisos de pago), cada una con su protección anotada.
- **Pruebas estructurales:**
  - Falla si existe una acción del servidor que no fue creada con `defineAction`.
  - Falla si existe una ruta de `api/` fuera de la lista permitida.
  - Falla si un lookup devuelve un campo que no está en la lista de campos permitidos (identificador, nombre, código, orden, nivel, activo).
- **Aceptación:** una acción `staff` sin sesión, con el módulo apagado, sin el permiso o con PIN donde no se admite devuelve "no autorizado" y no ejecuta nada; una entrada inválida no llega a la función; superar el límite devuelve un error claro; una fila creada o modificada desde una acción queda con quién la creó y quién la modificó, y una creada por una tarea queda sin autor; una acción transaccional que falla a la mitad no deja nada escrito, ni tareas encoladas; enviar dos veces el mismo formulario ejecuta una sola vez; un lookup sin sesión del personal devuelve "no autorizado", y con sesión devuelve solo identificador y nombre aunque la persona no tenga el permiso de administrar esa entidad.
- **Pruebas:** unitarias de `authorize` (los cinco rechazos y el caso feliz); integración de `defineAction` y del límite; de `withTransaction` (corte a propósito en el medio: no queda nada; reintento ante un bloqueo cruzado); del doble envío; de las columnas de auditoría (personal, cliente, superadmin y sistema); las dos estructurales.
- **Ayuda:** ninguna.

### P11. Almacenamiento e imágenes (0.9)

- **`src/core/storage/`:** interfaz `StorageProvider` con `putPublic`, `putPrivate`, `getPrivateSignedUrl(key, ttlSeconds)`, `delete`; implementación sobre R2 con el cliente S3; doble en memoria para las pruebas.
- **Dos espacios** (`14`, sección 4): **público** (medios de la web, logo) y **privado** (firmas, PDF, importaciones, adjuntos). Lo privado solo se entrega con un enlace firmado de corta duración (5 minutos por defecto), generado **después** de `authorize`.
- **Imágenes** (`processImage`): valida el tipo **por contenido**, rechaza SVG y todo lo que no sea JPG, PNG o WebP, límite de 10 MB, re-codifica a WebP en tres anchos (480, 960 y 1600 px) y **descarta los metadatos** (incluida la ubicación).
- **Claves de archivo:** generadas por el sistema (ULID), nunca con el nombre que subió la persona.
- **No entra:** biblioteca de medios (tarea 1.6); acá solo el servicio, que usan el logo del negocio (P17) y las importaciones (P12).
- **Aceptación:** una imagen subida queda en el espacio público en tres tamaños y sin metadatos; un archivo privado no se puede abrir sin el enlace firmado y el enlace vence.
- **Pruebas:** unitarias de la validación (SVG, archivo con extensión falsa, archivo pesado) y de que se pierden los metadatos; integración con el doble.
- **Ayuda:** ninguna.

### P12. Auditoría e importaciones (0.8)

- **Tabla `audit_log`:** `id`, `actor_type` (`staff`, `superadmin`, `customer`, `system`), `actor_staff_member_id`, `actor_user_id`, `authorized_by_staff_member_id` (nulos), `action` VARCHAR(80), `entity_type` VARCHAR(60), `entity_id` (nulo), `before`, `after` (JSON, nulos), `reason` VARCHAR(500) (nulo), `location_id`, `device_id`, `ip` (nulos), `created_at`. Índices por entidad, por fecha y por actor. **Sin `updated_at`:** nunca se modifica.
- **Alcance (U9):** el registro es solo para **acciones sensibles**, no para todo cambio: lo común ya queda cubierto por las cuatro columnas de cada tabla. En la etapa 0 se registran: alta, baja y cambio de rol de una persona; permisos de un rol; permisos extra; PIN reiniciado y desbloqueos; dispositivos enrolados y revocados; autorizaciones con PIN; cambios de configuración; ingresos del superadmin. Cada etapa siguiente declara en su plan qué acciones suma (anulaciones, descuentos, devoluciones).
- **`audit(tx, datos)`:** se llama dentro de la **misma transacción** que el cambio. Nunca guarda contraseñas, PIN, claves ni códigos: una función de limpieza los quita de `before` y `after`.
- **No existen** funciones para modificar o borrar la auditoría.
- **Pantalla `/admin/auditoria`** (permiso `audit.view`): lista por fecha, con filtros por persona y por acción; detalle con el antes y el después.
- **Tabla `import_jobs`:** `id`, `type`, `status` (`uploaded`, `validating`, `ready`, `importing`, `done`, `failed`, `cancelled`), `file_key` (nulo; privado), `original_filename`, `total_rows`, `valid_rows`, `error_rows`, `error_report` (JSON: fila, columna y mensaje; **sin la fila completa**), `related_type`, `related_id`, `location_id` (nulos), `created_by`, `finished_at`, `created_at`, `updated_at`.
- **Motor de importación** (`src/core/imports/`): cada importador se define con su tipo, su permiso, sus columnas, la validación de una fila y cómo se guarda. Flujo: subir el archivo (CSV o planilla) → validar en segundo plano → mostrar cuántas filas están bien y los errores → confirmar → importar por tandas → **borrar el archivo**.
- **Componente de importación** reutilizable (tres pasos: subir, revisar, confirmar) y pantalla `/admin/importaciones` con el historial.
- **No entra:** ningún importador real en este paso. El primero es el de feriados (P13); después, contingentes (bloque F) y clientes de Neftis (bloque H). Acá el motor se prueba con un importador de prueba.
- **Aceptación:** un cambio auditado deja su fila con antes y después; un archivo con errores muestra fila, columna y motivo; al terminar, el archivo ya no existe.
- **Pruebas:** integración de `audit` (misma transacción: si el cambio falla, no queda auditoría) y de la limpieza de datos sensibles; integración del motor con el importador de prueba: archivo correcto, con errores, cancelado, y borrado del archivo.
- **Ayuda:** temas "Ver qué se hizo en el sistema (auditoría)" e "Importar una planilla".

### P13. Sedes, horarios, feriados y días especiales (0.6)

- **Tablas:**
  - `locations`: `id`, `name`, `address`, `phone`, `timezone` (por defecto `America/Argentina/Buenos_Aires`), `latitude`, `longitude` (`DECIMAL(9,6)`, nulos), `is_active`, `archived_at`, `created_at`, `updated_at`.
  - `business_hours`: `id`, `location_id`, `weekday` (1 = lunes … 7 = domingo), `opens_at`, `closes_at` (`TIME`), `created_at`, `updated_at`. Puede haber más de un tramo por día. **Un día sin filas está cerrado.**
  - `holidays` (**registro de feriados**, como en conmomet, U3): `id`, `date` (`DATE`, único), `name` VARCHAR(100), `created_at`, `updated_at`. Vale para toda la instalación.
  - `calendar_exceptions` (**horario de un día puntual**, por sede): `id`, `location_id`, `date` (`DATE`), `type` (`closed`, `special_hours`), `opens_at`, `closes_at` (nulos), `description`, `created_at`, `updated_at`. Único por sede y fecha.
- **Reglas** (`src/core/hours/`), con `getOpeningHours(locationId, date)`, que devuelve si abre, sus tramos y si es feriado:
  - Si la fecha tiene una excepción, **manda la excepción**: `closed` es cerrado; `special_hours` abre con el horario cargado (obligatorio).
  - Si no tiene excepción, vale el horario habitual de ese día de la semana, **sea o no feriado**.
  - `isHoliday` sale del registro de feriados y no cambia el horario por sí solo: lo usan después los precios (etapa 3).
  - **Un feriado con horario propio** (U4) es un feriado más una excepción `special_hours` en esa fecha.
  - El cierre tiene que ser posterior a la apertura, y los tramos de un día no se pisan.
  - Ejemplo: los lunes no tienen horario (cerrado). El lunes 12 de octubre está en el registro de feriados y se le carga un horario especial de 14:00 a 20:00 → ese lunes abre de 14 a 20 y cuenta como feriado. Un feriado sin horario especial que cae lunes queda cerrado, como cualquier lunes.
- **Carga de feriados (U3):**
  - **A mano**, desde la pantalla: agregar, editar y borrar un feriado.
  - **Por planilla**, con el motor de P12: un importador `holidays` con dos columnas, fecha y nombre. Si la fecha ya existe, actualiza el nombre. Es el **primer importador real** del sistema.
  - **Ni el código ni las pruebas traen fechas de feriados reales** (D8): la carga inicial la hacemos nosotros después de desarrollar, con el importador, y el local la corrige cuando un feriado se mueve o aparece uno nuevo.
- **Pantallas** (permiso `settings.manage`):
  - `/admin/configuracion/sedes`: datos de la sede.
  - `/admin/configuracion/horarios`: la semana como siete tarjetas (tocar un día para poner sus horarios o marcarlo cerrado).
  - `/admin/configuracion/feriados-y-dias-especiales`: **una sola lista por fecha** que junta feriados y días con horario especial. Cada fila dice qué día es, si es feriado, y si abre, cierra o tiene horario especial. Al tocar un feriado se puede definir "ese día: horario habitual, cerrado u horario especial". Botones "Agregar feriado", "Agregar día especial" e "Importar feriados".
- **Lookups:** `locations` y `holidays`.
- **No entra:** generar franjas (etapa 4), avisar que se cierra un día con reservas (tarea 4.10), precios de feriado (etapa 3).
- **Aceptación:** el ejemplo del lunes feriado da el resultado esperado; se importa una planilla de feriados de prueba y después se edita uno a mano; todo se carga cómodo desde el celular.
- **Pruebas:** unitarias de `getOpeningHours` (día habitual, día sin horario, las dos excepciones, feriado con y sin horario especial); integración de las acciones con sus validaciones y su auditoría, y del importador de feriados (alta, fecha repetida, fecha inválida). Las fechas de las pruebas son inventadas.
- **Ayuda:** temas "Horarios de apertura" y "Feriados y días especiales", con el ejemplo del lunes feriado.

### P14. Roles y permisos (0.4)

Sigue `15`.

- **Tablas:**
  - `roles`: `id`, `key` VARCHAR(40) único e inmutable, `name`, `description`, `level` (1 a 100), `is_system`, `archived_at`, `created_at`, `updated_at`.
  - `role_permissions`: `id`, `role_id`, `permission` VARCHAR(80), `value` `DECIMAL(12,2)` (nulo), `created_at`, `updated_at`. Único por rol y permiso.
  - `staff_members`: `id`, `user_id` (nulo, único), `first_name`, `last_name`, `email` (nulo), `phone` (nulo), `role_id`, `pin_hash` (nulo), `pin_failed_attempts`, `pin_locked_until` (nulo), `is_active`, `archived_at`, `created_at`, `updated_at`.
  - `staff_permission_grants`: `id`, `staff_member_id`, `permission`, `value` (nulo), `reason` VARCHAR(255) obligatorio, `granted_by`, `created_at`. Único por persona y permiso. **Sin vencimiento.**
  - `staff_member_locations`: `staff_member_id`, `location_id`, `created_at`. Clave primaria por los dos.
  - `permission_defaults_applied`: `permission` (clave primaria), `applied_at`.
- **Datos iniciales por migración:** los siete roles de `15`, sección 8, con su `key`, nivel y marca de sistema. Se buscan siempre por `key`.
- **Permisos por defecto:** después de migrar, por cada permiso del catálogo que no esté en `permission_defaults_applied`, se lo asigna a sus roles por defecto y se lo anota. Así se asignan **una sola vez**: si el cliente después lo saca, no vuelve.
- **Permiso efectivo:** permisos del rol más permisos extra. En los que llevan valor, vale el mayor. Se calcula en cada pedido, sin caché.
- **Reglas de jerarquía** (el superadmin vale nivel 100):
  - Solo se crean, editan o asignan roles de nivel **menor** al propio, y solo se gestionan personas de nivel menor.
  - Nadie da un permiso que no tiene, ni se cambia su propio rol.
  - Un rol de sistema no se borra ni cambia de nivel o de `key`; sí de nombre.
  - No se archiva un rol con personas activas, ni se desactiva al último admin activo.
  - Todo cambio queda en la auditoría; los permisos extra, con su motivo.
- **Pantallas** (permiso `staff.manage`):
  - `/admin/personal`: personas en tarjetas (nombre, rol, estado). "Agregar persona": nombre, rol, sedes y, si va a ingresar con usuario, su email. El email es su **nombre de usuario**; no hace falta que reciba correo (U6). Quien opera solo con PIN no necesita email.
  - Ficha de la persona: rol, sedes, **permisos extra** (aparte, con su motivo y quién los dio), PIN (fijar o reiniciar) y desactivar.
  - `/admin/roles`: roles ordenados por nivel. Ficha del rol: sus permisos agrupados, con un interruptor por permiso y el campo del tope donde corresponde.
  - `/admin/permisos/[permiso]`: **"quién puede hacer esto"**, separando quién lo tiene por su rol y quién por un permiso extra.
- **Menú:** el menú del sistema interno se arma con los permisos efectivos.
- **Quién crea a quién (U2):** el superadmin crea al admin del cliente y puede crear a cualquiera; después, cada uno puede crear personas con roles de nivel menor al suyo.
- **Lookups:** `roles` (solo los que quien consulta puede asignar) y `staff-members`.
- **No entra:** contraseña temporal, ingreso y PIN (P15).
- **Aceptación:** un encargado no puede asignar el rol admin ni darse un permiso; quitar un permiso extra deja de autorizar en el pedido siguiente; la pantalla de un rol se entiende sin explicación.
- **Pruebas:** unitarias del permiso efectivo y de cada regla de jerarquía; integración de escalada de privilegios (asignar un rol superior, darse un permiso que no se tiene, editarse a sí mismo), permiso extra quitado, módulo apagado, asignación única de los permisos por defecto; punta a punta del alta de una persona con su rol.
- **Ayuda:** temas "Agregar una persona al equipo", "Roles: qué puede hacer cada uno" y "Darle a alguien un permiso extra".

### P15. Ingreso del personal, puestos, PIN y autorización en el momento (0.16)

Hay **dos formas de estar adentro** del sistema interno (U1):

| | Ingreso personal | Puesto del local |
|---|---|---|
| Qué es | Una persona entra con **su usuario y contraseña** | Un dispositivo **enrolado**: es el "usuario genérico del local" |
| Dónde | En cualquier dispositivo (su celular, su computadora) | La tablet o la computadora de recepción, de la caja |
| Qué se ve | Todo lo que sus permisos permiten, incluidos reportes, configuración y datos sensibles | **Solo lo necesario para operar**: las pantallas cuyos permisos admiten PIN (D4) |
| Quién hace cada cosa | La persona que ingresó | Quien ingresa **su PIN** |

- **Tablas:**
  - `enrolled_devices`: `id`, `location_id`, `name`, `token_hash` (único), `enrolled_by`, `last_used_at`, `failed_attempts`, `locked_until` (nulo), `revoked_at`, `revoked_by` (nulos), `created_at`, `updated_at`.
  - `staff_sessions`: `id`, `token_hash` (único), `staff_member_id` (nulo si es superadmin), `user_id` (nulo si es con PIN), `method` (`password`, `pin`), `device_id` (nulo), `ip`, `user_agent`, `last_activity_at`, `expires_at`, `ended_at` (nulo), `created_at`.
  - `action_approvals`: `id`, `token_hash`, `action`, `payload_hash`, `kind` (`confirm`, `authorize`), `operator_staff_member_id` (nulo), `approver_staff_member_id`, `device_id` (nulo), `expires_at`, `used_at` (nulo), `created_at`.
  - `staff_members` suma `must_change_password` (por migración).
- **Alta de una persona con usuario (D14):** quien la crea obtiene una **contraseña temporal** generada por el sistema, que se muestra **una sola vez** para dársela en mano. En su primer ingreso, la persona tiene que cambiarla. No se manda ningún email. Cuando exista un servicio de email, se suma la invitación por enlace sin cambiar esto.
- **Contraseña olvidada:** alguien de nivel mayor genera una nueva contraseña temporal; queda auditado.
- **Ingreso personal** (`/admin/ingresar`): email y contraseña, **sin botón de Google**. Si el rol es admin, o es el superadmin, exige **segundo factor** (aplicación de códigos, no depende del email); la primera vez obliga a configurarlo y entrega códigos de respaldo. Si tiene que cambiar la contraseña, lo hace antes de seguir. Después verifica que la ficha esté activa y crea la sesión (12 horas; 30 minutos sin uso).
- **Superadmin (U2, D13):** entra por el mismo lugar con el email y la contraseña de las variables de entorno; en su primer ingreso cambia la contraseña y configura el segundo factor.
- **Enrolar un puesto** (`/admin/dispositivos`, permiso `devices.manage`, con ingreso personal): "Enrolar este dispositivo", con nombre y sede. Deja en el dispositivo una credencial propia, de larga duración, que no se puede leer desde el navegador. No hay una contraseña compartida del local que se pueda filtrar. La lista muestra los puestos, su último uso y un botón para **revocar**.
- **Operar en un puesto** (`/admin/operador`):
  - Sin operador activo, el puesto muestra solo la pantalla para elegir quién opera: las personas de esa sede que tienen PIN (D9).
  - Se toca el nombre y se ingresa el PIN. Esa persona queda como **operador activo** hasta que pasan 5 minutos sin uso o toca "Cambiar de operador".
  - El menú del puesto muestra solo las pantallas cuyos permisos admiten PIN. Configuración, personal y roles, auditoría y reportes de dinero **no existen** en un puesto.
  - **Fuera de un dispositivo enrolado el PIN no sirve para nada.**
- **PIN en el momento (U1):** una acción puede declarar que **siempre pide el PIN**, aunque haya un operador activo (por ejemplo, abrir una caja). Aparece el teclado de PIN: quien ingresa el suyo es **quien queda como autor** de la acción, sea o no el operador activo, y tiene que tener el permiso.
- **Autorización en el momento** (`15`, sección 6): si quien opera no tiene el permiso de una acción que lo admite, aparece un diálogo donde **otra persona** con ese permiso toca su nombre e ingresa su PIN. La auditoría guarda a los dos.
- Las dos cosas usan el mismo mecanismo: el servidor emite una aprobación de **un solo uso** (2 minutos), atada a esa acción, a esos datos y a ese puesto. Los PIN fallidos cuentan para el bloqueo de esa persona. En la etapa 0 ninguna acción real las usa: se prueban con acciones de prueba. Los primeros usos reales son el descuento (tarea 4.6) y la caja (bloque B).
- **PIN:** de 4 a 6 dígitos; no se aceptan los obvios (todos iguales o en secuencia); se guarda con hash. Lo fija la persona desde su perfil o alguien con `staff.manage` y nivel mayor.
- **Bloqueos** (D5): por persona y por puesto. Alguien con `staff.manage` puede desbloquear a una persona.
- **Guardia de `/admin`:** todo lo que cuelga de `/admin`, salvo el ingreso, exige una de las dos formas de estar adentro. Además, cada acción vuelve a validar con `authorize`.
- **Mi perfil** (`/admin/perfil`, con ingreso personal): cambiar contraseña, fijar PIN, activar el segundo factor.
- **Reinicio del segundo factor:** lo hace alguien de nivel mayor, queda auditado; el del superadmin, solo por script.
- **No entra:** la vista cerrada para que firme el cliente en la tablet (etapa 2); la invitación por enlace (cuando haya email).
- **Aceptación:** se recorren a mano, en celular, las pantallas de P12, P13 y P14 (auditoría, importaciones, sedes, horarios, feriados, personal y roles); el superadmin entra con las credenciales de las variables, cambia su contraseña y configura el segundo factor; una persona creada con contraseña temporal entra, la cambia y opera según su rol; un admin no entra sin segundo factor; el PIN no funciona en un navegador sin enrolar; revocar un puesto corta sus sesiones; cinco PIN fallidos bloquean a la persona; en un puesto no se puede abrir la pantalla de personal ni la de auditoría; una acción que pide PIN queda a nombre de quien lo ingresó.
- **Pruebas:** integración de cada punto de la aceptación, más: contraseña temporal que no se puede seguir usando sin cambiarla, sesión vencida por inactividad, aprobación reutilizada, vencida o usada para otros datos, PIN de alguien sin el permiso, cuenta de cliente que intenta entrar a `/admin`; punta a punta del ingreso con segundo factor y de operar con PIN en un puesto enrolado.
- **Ayuda:** temas "Entrar al sistema", "Enrolar una tablet o una computadora como puesto", "Operar con PIN y cambiar de operador", "Cuándo el sistema te pide el PIN", "Autorizar una acción de otra persona" y "Si te bloqueaste u olvidaste la contraseña".

### P16. Centro de ayuda (0.17)

Sigue `17`, sección 2.

- **Contenido:** `src/content/help/<tema>.md` y `src/content/help/index.ts`. Cada entrada del índice tiene `id`, `category` (el mismo nombre que el grupo del menú), `title`, `keywords`, `file` y `screens` (las direcciones de las pantallas que documenta). Cada Markdown termina con un comentario `<!-- ref: … -->` con los archivos de código que implementan el flujo.
- **Pantalla `/admin/ayuda`:** temas agrupados por categoría, buscador por título y palabras clave que ignora mayúsculas y acentos, y lectura del tema. **Sin filtro: todos ven todo.** Es el último ítem del menú.
- **Botón de ayuda** en el encabezado de cada pantalla: abre el tema cuyo `screens` coincide con la dirección actual; si no hay, abre el centro de ayuda.
- **Prueba del índice** (completa la de P2): cada entrada tiene su archivo; cada archivo está en el índice; los archivos de `ref` existen; las direcciones de `screens` existen; no hay dos temas para la misma pantalla.
- **Cómo se escribe un tema:** `17`, sección 2.3.
- **Aceptación:** los temas escritos en los pasos anteriores se ven y se encuentran con el buscador; el botón de ayuda de la pantalla de horarios abre su tema.
- **Pruebas:** la del índice; unitaria del buscador ("horario" encuentra "Horarios", "dia" encuentra "día").
- **Ayuda:** tema "Cómo usar la ayuda".

### P17. Configuración, parte 2: pantallas (0.5)

- **`/admin/configuracion/negocio`** (permiso `settings.manage`): nombre comercial, logo (sube y recorta con el servicio de P11), colores, contacto y redes. Los colores se ven aplicados en una vista previa antes de guardar.
- **`/admin/configuracion/seguridad`** (permiso `settings.manage`): los valores de D5.
- **`/admin/plataforma`** (solo superadmin): módulos prendidos y tema.
- **Reglas:** todo cambio va por `setSetting`, queda en la auditoría con antes y después, y se ve en la app sin reconstruir ni reiniciar.
- **Aceptación:** cambiar el color primario cambia la app en el pedido siguiente; un admin del cliente no puede abrir `/admin/plataforma`.
- **Pruebas:** integración de las acciones (permiso, validación, auditoría) y del rechazo a quien no es superadmin.
- **Ayuda:** tema "Datos y marca del negocio".

### P18. Backups, errores, salud y alertas (0.14)

- **`.github/workflows/daily-backup.yml`**, como el de conmomet: todos los días a las 3 de la mañana y a mano; volcado comprimido de la base, control de tamaño mínimo, **cifrado** con una clave propia, subida al espacio **privado** de R2 y borrado de las copias de más de 30 días. Un juego de secretos por cliente (ambientes de GitHub).
- **`.github/workflows/restore-test.yml`:** una vez por mes y a mano. Baja la última copia, la descifra, la restaura en una MySQL temporal y comprueba que estén las tablas y la última migración. Si falla, el flujo falla y avisa.
- **Copia antes de desplegar con migraciones:** se dispara a mano el flujo de backup; queda en `despliegue.md`.
- **Registro de errores:** Sentry en la app (servidor y navegador) y en el worker, con el ambiente como etiqueta. **Sin datos personales:** se quitan emails, documentos, nombres y contenidos de formularios antes de enviar.
- **Salud:** tabla `service_heartbeats` (`service` clave primaria, `last_seen_at`). La tarea `system.heartbeat` la actualiza cada minuto desde el worker. `/api/health` responde mal si la base no contesta, si hay migraciones pendientes o si el worker no dio señales en 5 minutos.
- **Alertas:** errores nuevos y tareas `dead`, por el aviso por email del registro de errores. El monitor externo que consulta `/api/health` queda a definir (D10).
- **Dependencias al día:** actualización automática semanal de dependencias (`.github/dependabot.yml`).
- **Aceptación:** una copia cifrada aparece en R2 y la prueba de restauración la levanta; un error provocado llega al registro sin datos personales; apagar el worker hace que la salud responda mal a los 5 minutos.
- **Pruebas:** unitaria de la limpieza de datos personales; integración de la salud en sus tres casos.
- **Ayuda:** ninguna para el usuario; instructivo `docs/operacion/backups.md` (cómo restaurar a mano).

### P19. Alta de instancia y datos iniciales (0.10)

- **`scripts/setup-instance.ts`**, que corremos nosotros apuntando a una instancia nueva. Se puede correr más de una vez sin duplicar nada.
  1. Comprueba que estén todas las variables.
  2. Genera los **secretos propios** de la instancia (claves de sesión) y los muestra una sola vez para cargarlos en Railway. Nunca los escribe en el repositorio.
  3. Corre las migraciones (con el usuario dueño del esquema).
  4. Crea el **usuario de base de la app** y le da sus permisos (D6): sin borrar ni modificar las tablas de dinero y de auditoría. En la etapa 0 eso alcanza a `audit_log`; cada etapa que suma una tabla de dinero la agrega a este script.
  5. El **superadmin no lo crea este script**: se crea al arrancar la app, con `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD` (P9, U2). El script solo comprueba que esas dos variables estén.
  6. Carga los datos iniciales: una sede con el nombre indicado, la configuración por defecto, los módulos prendidos que se indiquen. Los roles ya los cargó la migración.
- **`docs/operacion/alta-de-instancia.md`:** todo lo que se hace a mano para un cliente nuevo: proyecto de Railway (servicios `web` y `worker`, MySQL, variables), espacios de R2, credenciales de Google con sus direcciones de retorno, secretos del backup en GitHub y DNS; y, cuando exista, el servicio de email con su dominio.
- **Aceptación:** con una base vacía, seguir el instructivo y correr el script deja una instancia en la que el superadmin entra con las credenciales de las variables, crea al admin del cliente con su rol y este opera.
- **Pruebas:** integración del script contra una base vacía y de una segunda corrida que no cambia nada.
- **Ayuda:** ninguna.

### P20. Cierre de la etapa

1. **Revisión de seguridad** del código de la etapa (`/security-review`), con foco en: ingreso y sesiones, PIN y dispositivos, jerarquía de roles, subida de archivos, enlaces firmados, límites de pedidos. Lo que aparezca se corrige y deja su prueba.
2. **Suite completa en verde**, incluidas las pruebas estructurales.
3. **Recorrido en celular** de todas las pantallas de la etapa.
4. **Ayuda:** leer cada tema como si fuera el usuario.
5. **Calibración:** completar la tabla de la sección 8 y recalcular las horas por tamaño de `10`.

## 7. Variables de entorno de la etapa

Todas se validan en `src/core/env.ts`. Ninguna se fija al construir la imagen.

| Variable | Para qué |
|---|---|
| `APP_ENV` | `local`, `test` o `production` |
| `APP_URL` | Dirección pública de la instancia |
| `DATABASE_URL` | Conexión de la app (usuario restringido) |
| `MIGRATION_DATABASE_URL` | Conexión del dueño del esquema; solo para migrar |
| `BETTER_AUTH_SECRET` | Clave de sesión, propia de la instancia |
| `STAFF_SESSION_SECRET` | Clave de las sesiones del personal y de los dispositivos |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` | Crean el superadmin al arrancar, solo si no existe ninguno (U2) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Ingreso con Google |
| `EMAIL_PROVIDER` | `none` (por defecto) o `resend` (U6) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Solo si `EMAIL_PROVIDER=resend` |
| `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Almacenamiento |
| `R2_PUBLIC_BUCKET`, `R2_PUBLIC_BASE_URL`, `R2_PRIVATE_BUCKET` | Los dos espacios |
| `SENTRY_DSN` | Registro de errores |
| `TEST_ACCESS_USER`, `TEST_ACCESS_PASSWORD`, `TEST_EMAIL_REDIRECT` | Solo con `APP_ENV=test` |

En GitHub (no en la app): usuario y token de Docker Hub; y, por cliente, la conexión de la base, las claves de R2 y la clave de cifrado del backup.

## 8. Registro para la calibración

Se completa al cerrar cada paso.

> **Cierre de la etapa (2026-11-28).** La tabla de abajo **quedó sin horas por paso**, y no por olvido: los pasos se ejecutaron de corrido en una sola sesión y varios se commitearon juntos, así que la hora de cada commit no mide lo que llevó cada uno, y las horas del usuario (planificación, revisión) no se registraron. Los únicos datos reales y verificables son estos:
>
> - **Tiempo de pared de toda la etapa:** de las 13:23 (primer commit de planificación) a las ~19:00 del mismo día, con una pausa por falta de internet del usuario. La ejecución con Sonnet fue **mucho más rápida que lo estimado** por tamaño; lo que más tiempo llevó no fue escribir código sino **estabilizar las pruebas de punta a punta** (hidratación, límites de pedidos, estados de navegador) y la **revisión de seguridad** (6 hallazgos corregidos, ver `etapa-0-revision-de-seguridad.md`).
> - **Resultado:** 20 pasos entregados, 477 pruebas de unidades e integración y 44 de punta a punta (celular y escritorio), 17 temas de ayuda, 13 migraciones.
> - **Para recalcular las horas por tamaño** hace falta que el usuario ponga sus propias horas (revisión, decisiones, pruebas a mano); sin ese dato, **no se tocan las horas por tamaño de `docs/10-plan-por-etapas.md`** y se las sigue tratando como hipótesis. Para las próximas etapas conviene anotar al cerrar cada paso cuánto llevó.

| Paso | Tamaño | Planificación (h) | Ejecución (h) | Pruebas y correcciones (h) | Notas |
|---|---|---|---|---|---|
| P1 | M | | | | |
| P2 + P5 | L | | | | |
| P3 | M | | | | |
| P4 | L | | | | |
| P6 | M | | | | |
| P7 + P17 | M | | | | |
| P8 | M | | | | |
| P9 | L | | | | |
| P10 | M | | | | |
| P11 | M | | | | |
| P12 | M | | | | |
| P13 | M | | | | |
| P14 | L | | | | |
| P15 | L | | | | |
| P16 | S | | | | |
| P18 | M | | | | |
| P19 | S | | | | |

## 9. Qué queda afuera de la etapa 0

Para que nadie lo construya antes de tiempo: ficha de cliente, hijos y vínculo por DNI (etapa 2); consentimientos y firma en tablet (etapa 2); catálogo y precios (etapa 3); franjas, reservas y aforo (etapa 4); ventas, pagos y numeración (etapa 5); biblioteca de medios, páginas y preguntas frecuentes (etapa 1); importadores reales (bloques F y H); cajas, comprobantes e impresión (bloques A, B y C).
