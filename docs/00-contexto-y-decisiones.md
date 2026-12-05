# Contexto y decisiones

> Nombre del proyecto: **Family Jump** (se mantiene por ahora). La idea es que el proyecto sea **transversal a este cliente** y se pueda ofrecer a otros.
> Estado: visión completa; modelo de datos en `09-modelo-de-datos.md` y plan con estimación en `10-plan-por-etapas.md`, ambos **actualizados con la revisión general del 2026-11-14** (seguridad en `14`, roles y permisos en `15`). Todavía no hay código.

## 1. Qué estamos construyendo

Una plataforma de gestión para una empresa que tiene un **local de camas elásticas y saltos para niños y adolescentes**, con un **pequeño patio de comidas**. Hoy el local funciona con un sistema de la competencia (Neftis, ver `05-referencias.md`) y lo vamos a **reemplazar**.

Lo que buscamos es lo contrario de lo que hacen la competencia y otros parques: en lugar de tener un menú por un lado, un turnero por otro y WhatsApp por otro, todo unificado en **una web propia, con dominio propio y marca propia**, donde el cliente pueda:

- ver la galería de fotos y los packs disponibles,
- sacar turnos y pagar,
- iniciar sesión y gestionar sus permisos de salto y sus consentimientos,
- ver la carta, pedir y pagar desde la mesa (QR).

Además, el sistema interno del local (recepción, caja, cocina, administración) vive en la misma plataforma.

## 2. Modelo de producto

- **Una instalación por cliente**: su propio despliegue, su propia base de datos, su propio dominio y su propia web a medida. **No es multi-tenant.**
- **El código es el mismo y replicable.** Hoy se construye para una empresa, pero tiene que poder venderse a otras (otros parques, restaurantes sin parque, otros rubros).
- Para eso: marca, precios, textos, horarios, reglas y datos fiscales se editan desde el admin (base de datos), no están en el código. Los módulos se prenden y apagan por instalación.

## 3. Decisiones tomadas por el usuario

| Tema | Decisión |
|---|---|
| Stack | **Next.js + MySQL + Drizzle** para migraciones. Drizzle confirmado: es lo más moderno y se arranca de cero. **Node 26** (2026-11-15): es la versión con soporte extendido vigente, con soporte hasta abril de 2029. |
| Base de código | **Desarrollo completamente nuevo.** menu-qr **no se integra ni se reutiliza como código**: se toman ejemplos y experiencia de ahí. |
| Alojamiento | Se replica lo de **conmomet**: **2 ambientes en 2 servidores Railway**. El deploy a `main` genera una imagen de Docker que se despliega **manualmente** en Railway (producción); el push a `develop` se despliega **automáticamente** en el ambiente de test. Como acá es **un solo repositorio**, hay una sola imagen (para la app y el worker). Detalle revisado contra conmomet el 2026-11-14: `02`, sección 7. |
| Replicabilidad | El mismo código se puede levantar en otro servidor y cargarle las particularidades del cliente: **logos, configuraciones e incluso módulos**. Sin multi-tenant: **los clientes no comparten nada más que el repositorio que se despliega** (cada uno con su instancia y su base). |
| Nombre | **Family Jump**, por ahora. |
| Estructura del repo | **Repo único y un solo código, sin carpetas por cliente**; lo que cambia entre clientes es configuración. Configuración de plataforma (nuestra) y de negocio (del cliente) en la base; secretos en variables de entorno; temas opcionales en `themes/` para webs a medida. Es **una sola app Next** organizada por módulos, no un monorepo de paquetes. Detalle en `02-arquitectura.md`, secciones 2 y 8. |
| Pruebas automáticas | **Cada funcionalidad se entrega con sus pruebas**, para que los cambios y las funcionalidades nuevas no rompan lo anterior. La suite corre sola y frena el despliegue si falla. Ver `10`, sección 1.b. |
| Ayuda | La **web pública** tiene una sección de ayuda que es, de verdad, una página de **preguntas frecuentes** que explica cómo se hace cada paso. El **sistema interno** tiene un **centro de ayuda como el de conmomet**. **Regla de desarrollo:** cada funcionalidad agrega o actualiza su ayuda en el mismo cambio (2026-11-14). Las preguntas frecuentes tienen **dos fuentes**: las de cómo funciona el sistema (nuestras, se actualizan con cada versión) y las del local (editables); el local **ordena las de las dos fuentes** y puede **ocultar** las nuestras. La ayuda interna va **sin filtro: todos ven todo**, con un **botón de ayuda en cada pantalla**. Ver `17-ayuda.md`. |
| Cambios en la base | **Solo por migración, nunca con un push** (2026-11-14). Ver `02`, sección 5.b. |
| Puesto del local y PIN | El dispositivo enrolado funciona como el **usuario genérico del local**: muestra solo lo necesario para operar, y quien hace cada cosa se identifica **con su PIN**, aunque no sea quien venía operando (por ejemplo, para abrir una caja). Los administradores ingresan **en otro dispositivo**, con su usuario, para ver reportes y datos sensibles (2026-11-14). Ver `14`, sección 2.3. |
| Superadmin | Un email y una contraseña en **variables de entorno**; es quien crea a cada usuario con su rol (2026-11-14). |
| Feriados | Un **registro de feriados** como el de conmomet, con una carga inicial después de desarrollar y edición desde la administración. **Un feriado puede tener su propio horario** (2026-11-14). Ver `09`, sección 4.1. |
| Ramas y versiones | Una rama por paso, con los comandos **`/feature-start`, `/feature-finish` y `/release`** replicados de conmomet (2026-11-14). |
| Email | **Queda preparado, pero todavía no funciona**: no hay servicio de email (conmomet tampoco tiene). Nada puede depender de que un email llegue (2026-11-14). Qué deja de funcionar sin email: `18`, sección 9. |
| Componentes únicos | En cuanto se define un componente (buscador, filtros, selectores), es **el mismo en todo el código**: misma estética y mismo funcionamiento en todos lados (2026-11-14). |
| Lookups | El backend tiene **puntos de consulta livianos y sin permisos** para llenar los selectores de toda la app (2026-11-14). |
| Consumo interno | El de empleados y el de socios o gerentes se contabiliza **a costo final** (confirmado por el cliente, 2026-11-14). |
| Plan de ejecución de la etapa 0 | Sus decisiones propias (herramientas, direcciones, valores de seguridad, dos usuarios de base, permisos iniciales, resguardos de los lookups) quedaron **aprobadas** el 2026-11-14. Ver `etapas/etapa-0-base.md`, sección 2. |
| Plan de ejecución de la etapa 2 | **Aprobado completo** el 2026-12-02: sus propuestas (K1 a K20: permisos, normalización y búsqueda, textos legales fijos, `signature_pad` y `pdf-lib`, firma en la tablet desde la ficha, fusión, tablas que no se borran, direcciones del portal) y sus siete puntos de alcance. Entre ellos: **no se muestra el email de la ficha al vincular por DNI**, ni enmascarado; la **firma grupal y la anónima** se construyen con su reserva (bloques F y A); la **firma en la tablet** se adelanta del bloque A. Ver `etapas/etapa-2-clientes-y-consentimientos.md`, secciones 2 y 7. |
| Plan de ejecución de la etapa 3 | **Aprobado completo** el 2026-12-05: sus propuestas (R1 a R23: catálogo núcleo, unidades editables, categorías en dos niveles, permisos solo para el admin, "gana la primera regla de la lista", mapa de precios de la semana, historial, combos con recargos, motor por unidad, "Probar precios", bloques de la web) y sus diez puntos de alcance: los bloques de precios y promociones de la web entran en la etapa 3; salto y paquete se cargan sin su configuración propia; la pausa rápida del encargado va a la etapa 4; las promos no se combinan salvo que lo permitan y gana la de más arriba; en el N por M sale gratis la más barata de cada grupo; sin cupones; **reglas de precio y promociones con sede opcional**; **IVA solo 21 % y 10,5 %**; un componente único para reordenar; paquetes con precio por persona. Ver `etapas/etapa-3-catalogo-precios-y-promociones.md`, sección 2.3. |
| Plan de ejecución de la etapa 4 | **Aprobado completo** el 2026-12-05: aforo con diseño genérico (zonas con capacidad propia, sin tope del local), la tarea 5.1 (ventas) se adelanta a la etapa 4 con un pago simulado hasta Mercado Pago, la reserva web exige cuenta, el cliente reprograma desde el portal si no sube el precio, combos con un salto, reserva "Sin datos" en recepción, topes de descuento 10/30/100 %, franja en curso solo en recepción (20 min). Ver `etapas/etapa-4-reservas-y-aforo.md`, secciones 2.3 y 8. |
| Dinero como en un sistema contable | **Un movimiento de dinero nunca se borra ni se modifica**: uno equivocado se corrige con otro igual y opuesto, y una venta cancelada genera una **nota de crédito** (2026-12-05). Ventas, líneas, descuentos y cobros solo se agregan; el estado de una venta se calcula. Ver `09`, secciones 1 y 2.6, y `etapas/etapa-4-reservas-y-aforo.md`, sección 4.4. |
| Oferta armada por el cliente | El cliente **arma él mismo** sus paquetes de cumpleaños y eventos, packs de grupos y promociones, con lo que quiera incluir y sus precios: tiene que ser **flexible**. No se le pregunta qué incluye cada paquete; se le da la herramienta. Referencia: los tres cumpleaños de Altitude, con precio según día, horario y sala, mínimo de invitados y cumpleañero bonificado (2026-11-14). Ver `09`, sección 9. |
| Transacciones | **Nada queda a medias**: toda operación que escribe más de una cosa es una sola transacción; los servicios externos (pagos, ARCA, impresión, email) van fuera de la transacción, guardando primero la intención; lo que puede llegar dos veces se procesa una sola (confirmado el 2026-11-14). Ver `09`, sección 2.8. |
| Auditoría en la base | **Cualquier tabla lleva, como mínimo, `created_at`, `updated_at`, `created_by` y `updated_by`.** Una auditoría más profunda se hace más adelante (2026-11-14). El **registro de acciones sensibles** se mantiene desde la etapa 0, acotado a permisos y roles, autorizaciones con PIN y configuración (confirmado el 2026-11-14). Ver `09`, sección 1. |
| Pantallas en vivo y cortes de red | En la entrega 1 **no hay websockets**: lo que se ve en vivo consulta al servidor cada pocos segundos. Toda pantalla en vivo avisa cuando queda **sin conexión**, se recupera sola y al reconectar vuelve a pedir el estado completo (confirmado el 2026-11-14). Ver `02`, sección 5.d. |
| Integración con ARCA | Los **requisitos de la integración** (ticket de acceso compartido y cifrado, emisión sin duplicar, fechas, ambiente y certificados) quedaron **confirmados** el 2026-11-15, después de revisar el plan de conmomet. El **certificado de homologación ya está**. El cliente **ya factura por web service** y **puede necesitar Factura A**. **Producción sigue siendo solo Docker.** Ver `04`, sección 10. |
| Ingreso de clientes | **"Continuar con Google"** como camino principal, sin crear usuario ni contraseña; quien no tiene Google **crea su usuario** con email. Ver `14`, sección 2.1. |
| Clientes migrados | Los clientes que vienen de Neftis **vuelven a crear su usuario**, pero lo pueden **vincular a su DNI ya cargado** para no volver a cargar nada. El vínculo **se verifica** (confirmado el 2026-11-14): si el email coincide se vincula solo; si no, con un código al email de la ficha o con aprobación en recepción. Ver `14`, sección 2.2. |
| Roles y permisos | **Un rol por persona más permisos extra por persona** que solo suman, con jerarquía de roles, como en conmomet (confirmado el 2026-11-14). Los permisos extra **no vencen**. Ver `15-roles-y-permisos.md`. |
| Orden de la entrega 1 | **El CMS va al final**, para que las reservas no dependan de él (confirmado el 2026-11-14). Ver `10`, sección 5.3. |
| Gestión de personal (etapa siguiente) | Más adelante el sistema va a gestionar también al **personal del local**: ficha de cada persona, **fichaje desde el celular con control de ubicación** para evitar fraude y **liquidación de sueldos**, para **jornalizados y mensualizados**. **No se entrega ahora**; queda registrado para planificarlo. La **liquidación de sueldos** va a tener un **plan específico y muy meticuloso**, por sus muchas particularidades; no se mete ahora. Ver `16-gestion-de-personal.md`. |
| Horarios y días de apertura | **Configurables** desde el admin, con **excepciones por fecha**: por ejemplo, los lunes está cerrado, pero un lunes feriado abre. Ver `09`, sección 4.1. |
| Seguridad | Las reglas de `14-seguridad-y-datos-personales.md` (propuestas por Claude en la revisión del 2026-11-14) quedan **aceptadas**, salvo lo marcado ahí como "a confirmar" o "a validar". |
| Cuenta en el check-in | Al pagar la hora de salto en el local se pueden sumar comida, combos, medias y bebidas (opcional) en **una sola cuenta**, y la comanda de esos ítems se genera **al cobrar**. Una vez cerrada, queda cerrada: para pedir algo más se abre una **cuenta nueva en una mesa**. |
| División de mesas | Una cuenta de mesa se tiene que poder **dividir en varios pagos** (por ejemplo, dos familias en una misma mesa). |
| Gift cards | Son **ingreso al momento de la compra**; el canje no genera un nuevo ingreso. |
| Contingentes | Firma el consentimiento **un responsable** por todos los niños. |
| Identificadores | **ULID como clave primaria** en todas las tablas; el personal y los clientes ven códigos o números públicos cortos. |
| Cortes de internet | Se trabaja **con los celulares como respaldo** (y la PC conectada al celular como módem); **sin desarrollo extra**. Ver `13-sin-internet.md`. |
| Idioma del código | Tablas, columnas y **todo el código en inglés**; la interfaz, en español. |
| Franjas de salto | **Una hora, arrancando en punto**: 50 minutos de salto y 10 de recambio, con el **recambio configurable** (5, 10, 15 minutos…). Packs de 2 o 3 horas ocupan franjas seguidas. No hay productos de media hora. El salto **arranca en punto** aunque la familia llegue tarde; la familia tiene que estar **15 minutos antes**. |
| Tablero de aforo | Un **buen tablero visual** de las franjas horarias y el aforo reservado (ver `09`, sección 6.2.b). |
| Referencias de diseño | El usuario va dejando capturas de pantalla en `design-references/` para tomar ideas de diseño. |
| Reservas | Se puede reservar **sin nombrar a cada participante** hasta el check-in, y existe el **saltador sin datos** ("consumidor final") como atajo. Una reserva web sin pagar se **retiene 15 minutos**. |
| Datos del cliente | **Se cargan una sola vez**: no se vuelven a pedir al sumar packs, y un cliente que vuelve se **autocompleta** (queja concreta del cliente sobre Neftis). |
| Variantes, subrecetas y precios | **Variantes con stock propio** (talles de medias, sabores de gaseosa); **subrecetas en dos modos** (por tanda con stock propio, o armadas al vender); **precios de venta con IVA incluido**. Detalle en `09`, secciones 1 y 7. |
| Stock negativo | **Permitido con alerta**, para no frenar la venta (configurable). |
| Unidades | Las de Argentina: **gramos, kilos, centímetros cúbicos, litros y unidades**. |
| Notas en comandas | Cada ítem puede llevar una **nota** que viaja a la comanda (mejora frente a Street Flame, junto con combos y variaciones). |
| Productos y stock | Productos de **reventa** (gaseosa), **con receta** (hamburguesa), **combos**, **variaciones** en productos y combos, **elaboraciones propias** (salsa) e **ingredientes comprados** con unidades, precios y proveedores. Cada venta descuenta lo que consume; las elaboraciones descuentan sus ingredientes al prepararse. Merma flexible y ajuste por conteo físico. Hay que **mejorar** lo que tiene Street Flame. Detalle en `09`, sección 12. |
| Simplicidad de uso | **Requisito central.** El cliente encuentra Neftis complejo, difícil de seguir, complicado para cargar reservas, con módulos que no sirven y pantallas que marean. Family Jump tiene que ser **lo más sencillo, gráfico y fácil de leer posible**. Ver sección 5. |
| Referencias de gastronomía | **Vendty** (POS colombiano) como referencia de comodidad y flujos gastronómicos (ver `05`). |
| Web y CMS | La web lleva **mucho trabajo de diseño y de gestión**: el cliente agrega banners promocionales, fotos y videos y modifica los textos con **total autonomía**. Detalle en `08-web-y-cms.md`. |
| Dedicación | El usuario dedica **unas 30 h por semana** al proyecto (planificar, revisar y probar). |
| Forma de trabajo | Tareas en paralelo **solo cuando sea posible y seguro**: por defecto, **una ejecución de código por vez** con planificación o correcciones en paralelo. El ritmo depende del consumo de tokens y de los límites de uso de Claude. |
| Contenido del cliente | El cliente **envía contenido rápido** (no es un riesgo para la web). |
| Primera entrega | **Web y sistema de reservas funcionando al 100 %.** "Al 100 %" incluye check-in, cobro presencial, facturación ARCA, cumpleaños y eventos, contingentes, gift cards y migración; **no** incluye combos de comida en el check-in. El alcance está cerrado pero es **flexible** (2026-11-14): **lo más importante son las reservas**, y la web con CMS se entrega junto si llega a tiempo. Estimación vigente: reservas listas alrededor de la semana 18,5 y entrega completa alrededor de la 20,5. Ver `10`, secciones 5.2 y 5.3. |
| Impresión | Se arranca con **PrintNode** (plan pago). El **agente propio** se ve más adelante y **solo si hace falta por costos**. Se imprimen tickets fiscales, comandas y pre-tickets (no pulseras). PC con Windows; tablets quizás a futuro. Ver `12-impresion.md`. |
| Migración | Neftis **permite exportar sus clientes** (datos, fecha de nacimiento, cumpleaños): solo hace falta un **importador**. |
| Orden de entrega | Se **planifica todo el proyecto**, pero la **primera entrega es la web y la gestión de reservas**. La **gastronomía va en una segunda etapa**. |
| Salidas sin cobro | Las cortesías, las comandas erróneas y el consumo interno (socios, dueños, empleados) **no se cobran, descuentan stock y no afectan la caja diaria**. Detalle en `07`. |
| Plataforma | **Unificada**: una web propia con reservas, cuenta, consentimientos, carta y packs. No links a sistemas separados. |
| Instalaciones | Una por cliente (sin multi-tenant), código reutilizable. |
| Facturación | **Consumidor final** como caso general, y **factura A cuando un cliente la pida** (empresas, escuelas, contingentes). El diseño debe permitir sumar otros comprobantes sin rehacer nada. |
| Ventas sin factura | El sistema debe permitir **cobrar sin emitir comprobante fiscal**, y esa plata debe tener un **flujo separado en los reportes** (facturado con IVA vs. no facturado). **Puede ser en efectivo o con débito** (pedido explícito del cliente, 2026-11-14); qué medios de pago lo permiten es configuración. Ver `04`, sección 1. |
| Sedes | Una por ahora, con el modelo preparado para sumar otra. |
| Salto | Se cobra por **tiempo**: turnos de **una hora** (50 minutos de salto y 10 para desalojar, configurable) y packs de 2 o 3 horas para cumpleaños. No hay turnos de media hora. |
| Medias antideslizantes | Son obligatorias pero son un **producto de venta**; no afectan el control de acceso. En la entrega 1 se venden **sin control de stock** (decidido el 2026-11-14); el inventario llega con la entrega 2. Mientras tanto se venden **también por la web**, el **talle se marca al entregar** y recepción marca la entrega en el check-in (confirmado el 2026-11-14). Detalle en `09`, sección 7.b. |
| Consentimientos | Textos legales **cargados por el cliente** desde un ABM, **versionados**. Si un responsable firmó una versión vieja, el sistema le pide firmar la nueva. |
| Proveedores | Después del MVP, pero el modelo debe soportar **producto ↔ proveedor ↔ precio por proveedor con historial**, para comparar dónde conviene comprar y ver evolución de precios. |
| Mensajería | Una **bandeja unificada** (Instagram, email, TikTok y lo que se pueda) en un solo lugar. |
| Migración | Traer desde Neftis los **datos de clientes y de fidelización**. Los datos de facturación no interesan. |
| Referencia de diseño | https://altitudebelgrano.com/: al usuario le gusta mucho su estética y cómo está armado; se toma toda la información posible, **adaptada a los colores, el logo y la estética de Family Jump**. Ver `11-referencia-altitude.md`. |
| Neftis, Dinner | Solo referencias; no son base, ni requisito, ni integración. |

## 4. Recomendaciones de Claude (todavía NO confirmadas)

Estas son propuestas que se discutieron y que el usuario aún no cerró. No tomarlas como decididas.

1. **Cuenta abierta por mesa.** Las notas del usuario indican que, fuera del check-in, la gastronomía va por cuentas de mesa; la idea de asociar la cuenta a la reserva o pulsera de la familia **no está confirmada** (ver `07`).
2. **Factura electrónica (WSFE de ARCA) en lugar de controlador fiscal**; el ticket se imprime con PrintNode (decidido). A confirmar con el contador.
3. **Un único registro de ventas**: todas las ventas se registran; lo que cambia es si tienen comprobante fiscal o interno. No se construyen mecanismos para borrar o esconder ventas.
4. Sugerirle al cliente **doble conexión con 4G y UPS**. El QR de reserva lleva un código opaco; el QR firmado queda para cuando haga falta trabajar sin internet (ver `13`).
5. **Skill de conocimiento gastronómico** disponible en este proyecto (ver `03-gastronomia-comandas.md`).
6. **SSE en lugar de websockets** para la pantalla de cocina de la entrega 2 (ver `02`, sección 5.d). Se decide en el plan de esa entrega.
7. **Punto de venta y certificado propios** para Family Jump, distintos de los del sistema actual del cliente (ver `04`, sección 10.7). Se resuelve con el contador cuando haga falta; **no es determinante para el plan** (usuario, 2026-11-15).

Confirmadas el 2026-11-14 y pasadas a la sección 3: roles y permisos como en conmomet, vínculo de cuenta por DNI con verificación, CMS al final de la entrega 1 y manejo de las medias sin inventario.

## 5. Principios de UX

Requisito del usuario: la aplicación tiene que ser **lo más sencilla, gráfica y fácil de leer posible**, justo lo contrario de Neftis. Bajado a reglas (propuesta de Claude sobre ese requisito):

1. **Lo que no se usa, no existe.** Un módulo apagado no aparece en ningún lado: ni en menús, ni deshabilitado, ni "próximamente". Nada de módulos ajenos al negocio.
2. **Cada rol ve solo lo suyo.** Recepción ve reservas y check-in; caja ve la caja; cocina ve sus comandas. El menú se arma según el rol.
3. **Pocas cosas por pantalla.** Primero lo importante; el detalle, a un clic. Nada de tablas con decenas de columnas por defecto.
4. **Gráfico antes que tabular.** Tableros con indicadores grandes y gráficos simples; calendarios y grillas visuales para reservas y aforo; colores con significado (libre, casi lleno, completo).
5. **Las tareas frecuentes, en pocos pasos.** Cargar una reserva o hacer un check-in tiene que poder hacerse en segundos, en pleno pico de gente.
6. **Lenguaje del negocio**, no técnico: "reserva", "turno", "familia", no "registro" ni "entidad".
7. **Mobile first, siempre (decidido por el usuario).** Cada módulo se diseña y construye **primero para celular**, tiene que verse bien en **celular y tablet**, y después en computadora de escritorio. Aplica a todo: web pública, portal del cliente y sistema interno.
8. **Los datos se cargan una sola vez (decidido por el usuario).** Nunca se le pide dos veces el mismo dato a nadie en un mismo flujo, y lo que ya está en el sistema se autocompleta (cliente que vuelve, sus hijos, sus datos de facturación).

## 6. Cómo trabajamos

- El usuario y Claude planifican juntos; **Claude escribe el código**.
- Orden acordado: (1) visión a nivel medio/alto → (2) modelo de datos → (3) plan por etapas y estimación → ejecución.
- El usuario todavía **no habló con el cliente** sobre varios puntos (ver `06-estimacion-y-pendientes.md`).
