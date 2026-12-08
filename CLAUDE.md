# family-jump

Plataforma de gestión para un local de camas elásticas (con patio de comidas), pensada para replicarse a otros clientes. **Estado: etapas 0 (base), 1 (web pública y gestor de contenidos), 2 (clientes, familias y consentimientos) y 3 (catálogo, precios y promociones) ejecutadas; la suite completa pasó el 2026-12-05 y el usuario confirmó las decisiones del cierre de la etapa 3. La etapa 4 (reservas y aforo) se terminó de ejecutar el 2026-12-08 y falta que el usuario corra la suite completa; falta también que rote las claves y apruebe los cierres de las etapas anteriores que sigan abiertos.** Empezá por `README.md` y `docs/`. Planes de ejecución: `docs/etapas/etapa-0-base.md` y `docs/etapas/etapa-1-web-y-cms.md` (con sus revisiones de seguridad). La etapa 2 está ejecutada (`docs/etapas/etapa-2-clientes-y-consentimientos.md`, con su registro del cierre y `etapa-2-revision-de-seguridad.md`). La etapa 3 está ejecutada (`docs/etapas/etapa-3-catalogo-precios-y-promociones.md`, con su registro del cierre y `etapa-3-revision-de-seguridad.md`). La etapa 4 está ejecutada (`docs/etapas/etapa-4-reservas-y-aforo.md`, con su registro del cierre y `etapa-4-revision-de-seguridad.md`; sumó la tarea 5.1 de ventas).

## Cómo trabajamos

- El usuario y Claude planifican juntos; **las ejecuciones (el código) las hace Claude Sonnet**. Orden: visión → modelo de datos → plan por etapas → estimación → ejecución.
- Por defecto, **una sola sesión escribe código a la vez**; en paralelo solo se planifica o se corrige plan. Dos sesiones de código simultáneas solo con worktrees separados y en módulos que no se tocan.
- La estimación contempla planificación, ejecución con Sonnet y pruebas (método en `docs/06-estimacion-y-pendientes.md`, sección 0).
- Hablar en español rioplatense.
- Se planifica todo el proyecto, pero la **entrega 1 es la web (con gestor de contenidos, ver `docs/08-web-y-cms.md`) y la gestión de reservas**; la gastronomía es la entrega 2; la **gestión de personal** (fichaje y sueldos, `docs/16-gestion-de-personal.md`) es una etapa posterior, sin planificar todavía. Dentro de la entrega 1, **lo más importante son las reservas**; el alcance es flexible (`docs/10-plan-por-etapas.md`, sección 5.3).
- **Cada funcionalidad se entrega con sus pruebas automáticas**, escritas en la misma ejecución que el código, y toda la suite tiene que pasar. Un error corregido deja una prueba que lo reproduce. Ver `docs/10-plan-por-etapas.md`, sección 1.b.
- **Cada funcionalidad agrega o actualiza su ayuda en el mismo cambio que el código**: su tema en el centro de ayuda del sistema interno (como en conmomet: un Markdown por tema más un índice) y, si cambia un paso que hace el cliente, su pregunta en las preguntas frecuentes de la web (las de cómo funciona el sistema viven en el código; las del local, en la base). La ayuda interna no se filtra por rol. Ver `docs/17-ayuda.md`.
- **Todo cambio en la base de datos se hace por migración, nunca con push**: se cambia el esquema, se genera la migración con Drizzle, se versiona y se aplica. `drizzle-kit push` no se usa en ningún ambiente, tampoco en local. Una migración ya aplicada no se edita: se corrige con otra. Ver `docs/02-arquitectura.md`, sección 5.b.
- **Antes de ejecutar una etapa se escribe su plan de ejecución detallado** (`docs/etapas/`, formato en `docs/10-plan-por-etapas.md`, sección 1.c): Sonnet no decide nada por su cuenta. Sin ese plan, no se ejecuta.
- **Ramas con los comandos del proyecto** (`.claude/commands/`, replicados de conmomet): `/feature-start`, `/feature-finish` y `/release`. Trabajan solo en local; el push lo hace el usuario.
- **Cada etapa cierra con una revisión de seguridad** del código nuevo (`docs/14-seguridad-y-datos-personales.md`).
- Distinguir siempre lo **decidido por el usuario** de lo **recomendado por Claude y no confirmado** (`docs/00-contexto-y-decisiones.md`). No presentar una recomendación como decisión.
- Los textos de los docs son la fuente de verdad del plan: cuando se tome una decisión nueva, actualizar el doc correspondiente.

## Stack y despliegue (decididos)

- **Node 26**, Next.js + MySQL + **Drizzle** (solo con migraciones versionadas; nunca `push`).
- **Una sola app Next organizada por módulos** (`src/core`, `src/modules`, `src/ui`, `src/app`), no un monorepo. `src/core` es lógica de negocio pura y no importa nada de Next. Ver `docs/02-arquitectura.md`, sección 2.
- Ingreso de clientes: **Google** como camino principal, o usuario con email. Personal: **ingreso personal** con usuario y contraseña (reportes, configuración, datos sensibles) o **puesto del local** (dispositivo enrolado, el "usuario genérico del local"), donde cada acción se identifica con el **PIN** de quien la hace.
- **Superadmin por variables de entorno** (`SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`): se crea al arrancar si no existe y es quien crea a cada usuario con su rol.
- **Email preparado pero sin servicio contratado**: nada puede depender de que un email llegue; lo que depende de un email se apaga solo si no hay proveedor.
- **Lookups** (`/api/lookups/<clave>`): consultas livianas para los selectores de toda la app, **sin permiso** pero con sesión del personal; devuelven solo identificador y nombre, nunca datos de clientes, menores o dinero.
- **Feriados en su propio registro** (`holidays`), con carga inicial y edición desde la administración; el código no trae fechas de feriados.
- Impresión: **PrintNode** detrás de una interfaz propia (`PrintProvider`). Un agente propio se evalúa más adelante, solo por costos. Ver `docs/12-impresion.md`.
- **Todo el código en inglés** (tablas, columnas, variables, funciones); la interfaz, en español.
- Alojamiento como conmomet: dos ambientes en dos servidores Railway. `main` genera una imagen de Docker que se despliega manualmente a producción; `develop` se despliega automáticamente a test. **Una sola imagen** para los servicios `web` y `worker` y para todos los clientes: nada propio de un cliente se fija al construirla (sin `NEXT_PUBLIC_*` por cliente). Ver `docs/02-arquitectura.md`, sección 7.2.

## Reglas de diseño acordadas

- **Simplicidad de uso es requisito central**: el cliente abandona Neftis por complejo, difícil de seguir, con módulos que no sirven y pantallas que marean. La app tiene que ser lo más sencilla, gráfica y fácil de leer posible. Reglas en `docs/00-contexto-y-decisiones.md`, sección 5: lo que no se usa no existe, cada rol ve solo lo suyo, pocas cosas por pantalla, gráfico antes que tabular, tareas frecuentes en pocos pasos.
- **Un solo componente para cada cosa**: en cuanto se define un buscador, un panel de filtros, un selector o un diálogo, es **el mismo componente reutilizado en todo el código**, con la misma estética y el mismo funcionamiento. Viven en `src/ui`; una pantalla nunca arma el suyo. Si falta algo, se mejora el componente.
- **Los datos se cargan una sola vez**: nunca pedir dos veces el mismo dato en un flujo; autocompletar lo que ya está (cliente que vuelve, sus hijos, su facturación).
- Unidades argentinas (g, kg, cc, l, unidad); nada de unidades de EE.UU.
- **Mobile first en cada módulo**: se diseña y construye primero para celular, tiene que verse bien en celular y tablet, y después en escritorio. Sin excepciones (web pública, portal del cliente y sistema interno).
- Una instalación por cliente (su base, su dominio, su web). **No multi-tenant.** Mismo código para todos.
- Los clientes solo comparten el repositorio que se despliega; cada uno tiene su instancia y su base.
- **Repo único, sin carpetas por cliente.** Nunca `if (cliente === "X")` en el código: lo que varía va en configuración (en la base, tipada y validada), módulos o temas (`themes/`). Configuración de plataforma (superadmin) vs. de negocio (admin del cliente); secretos en variables de entorno. Ver `docs/02-arquitectura.md`, sección 8.
- Mismo esquema de base en todas las instancias: un módulo apagado oculta pantallas, menús y tareas, pero sus tablas existen.
- Marca, precios, textos, horarios, reglas y datos fiscales viven en la base y se editan desde el admin, no en el código.
- El núcleo no asume que se venden saltos ni comida; los rubros son módulos que se prenden por instalación.
- **Toda tabla lleva `created_at`, `updated_at`, `created_by` y `updated_by`**, como mínimo; las completa la capa de datos. La auditoría más profunda queda para más adelante; el registro `audit_log` es solo para acciones sensibles (permisos, roles, autorizaciones con PIN, configuración, anulaciones).
- **Pantallas en vivo**: sin websockets en la entrega 1 (consulta periódica); nunca quedan desactualizadas en silencio, se recuperan solas y al reconectar piden el estado completo, con un único mecanismo para toda la app (`docs/02-arquitectura.md`, sección 5.d).
- Montos con `Decimal`, nunca `Float`.
- **Nada queda a medias** (`docs/09-modelo-de-datos.md`, sección 2.8): toda operación que escribe más de una cosa es una sola transacción; ningún servicio externo (pagos, ARCA, impresión, email) se llama adentro de una transacción; lo que puede llegar dos veces se procesa una sola.
- **ULID como clave primaria** en todas las tablas; lo que ven personas son códigos o números públicos aparte.
- Un único registro de ventas: cada venta puede tener comprobante fiscal (con CAE) o interno. No se construyen mecanismos para borrar u ocultar ventas.
- **El dinero se registra como en un sistema contable** (decidido el 2026-12-05): un movimiento nunca se borra ni se modifica; se corrige con otro igual y opuesto, y una venta cancelada genera una **nota de crédito**. Ventas, líneas, descuentos y cobros solo se agregan; su estado se calcula.
- La facturación va detrás de una interfaz (ARCA como primera implementación).
- Los textos legales de consentimiento son versionados; lo firmado queda atado a la versión exacta.
- Se puede cobrar **sin comprobante fiscal en efectivo y con débito** (pedido del cliente); qué medios lo permiten es configuración, y hacerlo requiere permiso.

## Reglas de seguridad (detalle en `docs/14-seguridad-y-datos-personales.md`)

- **Toda acción del servidor valida permiso y módulo** con el helper único (`authorize`). Ocultar un menú o apagar un módulo no es seguridad. Única excepción: los lookups, que piden sesión del personal pero no permiso.
- El portal del cliente autoriza **por pertenencia**: cada consulta filtra por el cliente de la sesión.
- **Nunca mostrar ni autocompletar datos de un cliente o de un menor sin sesión verificada.** Vincular una cuenta a una ficha existente exige verificación; el DNI solo no alcanza.
- Una cuenta de cliente nunca da acceso interno; el personal se crea solo por invitación.
- Firmas, PDF, importaciones y adjuntos van al almacenamiento **privado**; los medios de la web, al público.
- Avisos de pago: validar la firma y consultar el pago a la API antes de actuar. Precios y promos se calculan siempre en el servidor.
- Roles y permisos: `docs/15-roles-y-permisos.md` (un rol por persona más permisos extra que solo suman, con jerarquía; **confirmado**).
- Datos reales (exportación de Neftis, listas de contingentes) **nunca van al repositorio ni al ambiente de test**.

## Referencias

- `/Users/lucascastro/ProjectsLucaster/conmomet`: otro sistema propio del usuario. **Solo lectura**; referencia de alojamiento, de roles y permisos, de pruebas, del centro de ayuda y, a futuro, de liquidación de sueldos. No se copia código.

- `/Users/lucascastro/ProjectsLucaster/menu-qr`: sistema propio del usuario (restaurante, Prisma, nació para EE.UU.). **Solo lectura y solo como referencia de ejemplos y experiencia: no se integra ni se copia código; Family Jump es un desarrollo completamente nuevo.** No modificarlo desde este proyecto.
- Neftis es la competencia: referencia de funcionalidad, no base ni integración.
- Vendty (POS colombiano): referencia de usabilidad y flujos gastronómicos (su facturación DIAN no aplica).
- Diseño de referencia: https://altitudebelgrano.com/ (inspiración de estructura, no copiar diseño ni imágenes).
