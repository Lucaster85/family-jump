# Etapa 3: catálogo, precios y promociones. Plan de ejecución

> **Plan aprobado por el usuario** (escrito el 2026-12-02; aprobado completo el 2026-12-05). **Ejecutado el 2026-12-05** (CA1 a CA8; registro del cierre al final de la sección 5; revisión de seguridad en `etapa-3-revision-de-seguridad.md`). Falta que el usuario corra la suite completa (`10`, sección 1.c). Baja a detalle las 4 tareas de la etapa 3 de `10-plan-por-etapas.md` (3.1 a 3.4) y suma los dos bloques de la web que la etapa 1 dejó esperando al catálogo. Sigue el formato de `etapa-2-clientes-y-consentimientos.md`.
>
> Lo que viene de decisiones del usuario está en `09` (secciones 1, 6.4, 7, 7.b y 9), `00` y `08`, y acá solo se referencia. Lo que este plan define por primera vez está en la sección 2.2 (**propuestas de Claude, aprobadas por el usuario el 2026-12-05**) y los diez puntos que cambian el alcance o tocan un documento, en la sección 2.3 (**decididos por el usuario el 2026-12-05**; los puntos 7 y 8, distinto de la propuesta). Lo confirmado está en la sección 7.

## 1. Reglas para quien ejecuta

Valen las de `etapa-0-base.md`, sección 1 (leer antes de empezar, un paso por ejecución, no decidir nada por cuenta propia, pruebas en la misma ejecución, cambios de base solo por migración, código en inglés e interfaz en español rioplatense, sin secretos, nada propio de un cliente, un solo componente para cada cosa, resumen al cerrar cada paso). Además:

1. **Leer antes de empezar:** `CLAUDE.md`, este documento completo, `09` secciones 1, 2.3, 2.8, 6.4, 7, 7.b y 9, `08`, `14` secciones 3 y 7, `15` secciones 7 a 9, `17` secciones 2 y 3, y `etapa-0-base.md` sección 5 (convenciones de base, acciones y pantallas).
2. **Lo que ya existe y se reutiliza** (no se vuelve a construir): `defineAction` (con transacción, idempotencia, módulo propio de la acción e `invalidatesWebContent`), `authorize`, `audit_log`, los lookups (`defineLookup`), el dinero (`src/core/money.ts`, `decimal.js`, nunca `number`), las fechas (`src/core/dates.ts`: `businessDate`, `localTime`, `fromLocalInput`), la zona del negocio (`businessTimeZone`), los horarios y feriados (`src/core/hours/rules.ts`: `weekdayOf` con 1 = lunes … 7 = domingo, `normalizeTime`, `validateRange`; tabla `holidays`), el texto enriquecido acotado (`src/core/web/richtext.ts` y `RichTextField`), los bloques de la web (`src/core/web/blocks.ts`, `PageBlocks`), la caché de contenido (`src/core/web/content-cache.ts`), el uso de medios (`src/core/web/media-usage.ts`), `NO_DELETE_TABLES` (`src/core/instance/setup.ts`) y los componentes de `src/ui` (`SearchBar`, `ListFilters`, `CardList`, `LookupSelect`, `Select`, `MoneyField`, `TextField`, `DateField`, `SwitchField`, `CheckboxField`, `Dialog`, `BottomSheet`, `ConfirmDialog`, `Tabs`, `StatusBadge`, `MediaPicker`, `MediaField`, `EmptyState`, `PageHeader`).
3. **Si falta un componente de `src/ui`, se mejora o se crea ahí**; una pantalla nunca arma el suyo. Esta etapa crea cuatro (sección 4.5).
4. **Mobile first sin excepciones:** cada pantalla se construye para 360 px y se prueba así antes de mirar tablet y escritorio. El catálogo lo carga el admin, muchas veces desde el celular.
5. **Precios en el servidor:** ningún precio ni descuento se calcula en el navegador para cobrar. El navegador solo muestra lo que devuelve el servidor (`14`, sección 5).
6. **Datos de ejemplo:** las pruebas usan productos y precios inventados (fábricas de `tests/helpers/factories.ts`). Los precios de Altitude son solo un caso de forma (`11`), nunca datos del cliente.

## 2. Decisiones de este plan

### 2.1. Ya decididas por el usuario (fuentes)

| # | Decisión | Dónde |
|---|---|---|
| U1 | **Tipos de producto:** reventa, con receta, combo, servicio por tiempo, paquete de evento y gift card | `09`, sección 7 |
| U2 | **Variantes** con precio propio (talles de medias, sabores; modalidades de un paquete, como sala abierta o cerrada) | `09`, sección 7, punto 1 |
| U3 | **Precios con IVA incluido**; montos `DECIMAL(12,2)`, nunca `Float` | `09`, sección 1 |
| U4 | **El cliente arma su propia oferta:** paquetes, packs, 2x1 y promociones desde la administración, sin código y sin pedirnos nada. Caso de referencia: los cumpleaños de Altitude, con precio según día, horario y sala | `00`, sección 3; `09`, sección 9 |
| U5 | **Combos y paquetes con grupos y opciones**, con cantidad **por persona o por evento** y recargo por opción | `09`, secciones 7 y 9 |
| U6 | **Reglas de precio** por día, franja, feriado y **modalidad** (variante) | `09`, sección 6.4 |
| U7 | **Promociones con dos ventanas:** para qué franjas vale (se evalúa contra **el inicio de cada ítem**, no contra la hora de compra) y cuándo se puede comprar. Tipos: N por M, porcentaje, monto y precio fijo; canal; combinable y prioridad | `09`, sección 6.4 |
| U8 | **Fotos del momento:** la venta guarda nombre, precio, descuento, IVA y unidad de negocio tal como eran (lo construye la etapa 5) | `09`, sección 2.3 |
| U9 | **Medias:** producto de reventa con talles, **sin stock** en la entrega 1; se venden por la web por cantidad y el talle se marca al entregar | `09`, sección 7.b |
| U10 | **Los bloques de la web leen el catálogo real**: nunca muestran un precio distinto al que se cobra | `08`, sección 2 |
| U11 | **Feriados en su propio registro** (`holidays`); el código no trae fechas | `CLAUDE.md` |

### 2.2. Propuestas de Claude, aprobadas por el usuario (2026-12-05)

Se revisaron por temas: estructura (R1, R4 a R6), permisos (R3), precios (R8 a R12), combos y paquetes (R13 y R14), motor de promociones (R15 y R18), "Probar precios", direcciones y lookup (R19, R22 y R23), y web e imágenes (R20 y R21). R2, R7, R16 y R17 se decidieron con los puntos 7, 8, 5 y 6 de la sección 2.3. Todas como se proponían.

| # | Propuesta | Por qué |
|---|---|---|
| R1 | **El catálogo es núcleo, sin módulo.** Unidades de negocio, categorías, productos de reventa, combos, precios y promociones funcionan siempre. Los tipos atados a un rubro se ofrecen solo con su módulo: **servicio por tiempo** con `bookings`, **paquete de evento** con `events` | `02`, sección 4 (catálogo genérico es núcleo); "lo que no se usa no existe" |
| R2 | **Sede opcional en reglas de precio y promociones** (decidido por el usuario el 2026-12-05, punto 7 de 2.3). Productos, variantes, categorías y unidades de negocio, con su precio base, son **de toda la instalación**. `price_rules` y `promotions` llevan `location_id` **nulo**: vacío vale para todas las sedes; con una sede, vale solo ahí. El selector de sede aparece **solo si hay más de una sede activa** y el cálculo del precio recibe la sede de la venta | Hoy no cambia nada en pantalla; una segunda sede puede tener sus precios y promociones sin migrar nada |
| R3 | **Permisos nuevos** (detalle en 3.1): `catalog.manage` (productos, categorías, unidades de negocio, variantes, combos, paquetes y precios) y `promotions.manage` (promociones). Los dos, **solo admin** por defecto y **sin PIN** (se usan con ingreso personal, como la configuración) | Lista tentativa de `15`, sección 7 ("productos · precios y promociones") |
| R4 | **Unidades de negocio:** una lista que edita el cliente (nombre y orden; se archivan). La migración carga cuatro con identificador fijo: **Salto**, **Tienda**, **Eventos** y **Gastronomía**. El código no depende de ninguna | Sirven para reportes y para etiquetar el comprobante; ninguna regla del código las necesita |
| R5 | **Categorías en dos niveles como máximo** (categoría y subcategoría), con unidad de negocio por defecto. La visibilidad por canal y el sector de producción se dejan para cuando se usen (caja del bloque B y gastronomía) | Pocas cosas por pantalla; un árbol profundo marea |
| R6 | **El tipo de un producto no cambia después de creado.** Única excepción futura: de reventa a con receta, que decide la entrega 2 | Las extensiones por tipo (salto, paquete) y las ventas guardadas dependen del tipo |
| R7 | **Alícuotas de IVA:** solo **21 %** (por defecto) y **10,5 %** (decidido por el usuario el 2026-12-05, punto 8 de 2.3), de una lista en el código. Se guardan como código (`21`, `10_5`). Si el contador pide otra, se suma a la lista sin migrar (la columna admite más códigos). El bloque C las traduce a los códigos de ARCA leídos del servicio (`04`, sección 10, punto 12) | Lo que no se usa no existe; el contador confirma antes del bloque C |
| R8 | **Precio que se aplica** (4.2): la **primera regla de la lista** que coincide con el producto, la sede (o "todas las sedes"), la variante (o "todas las modalidades"), el día, la hora y el feriado; si ninguna coincide, el precio de la variante; si no tiene, el precio base. El orden de la lista lo maneja el cliente con subir y bajar. La hora que cuenta es la del **inicio del uso** (la franja o el evento); sin uso con hora (unas medias en el mostrador), la de la compra | "De arriba hacia abajo, gana la primera" se explica en una línea y se ve en el mapa de precios; una prioridad numérica marea |
| R9 | **Feriado en reglas y promociones:** tres opciones. "Como el día que cae" (por defecto), "También todos los feriados" (la regla vale el feriado aunque caiga otro día: "Sábados y feriados") y "Nunca en feriados" ("Lunes a jueves, no feriados"). Una regla sin días y con "También todos los feriados" vale **solo** los feriados | Cubre los casos de Altitude sin un tipo de regla aparte |
| R10 | **Mapa de precios de la semana** en cada producto: una barra por día de una semana real que se elige (por defecto, la actual), partida en tramos de color según el precio y con el precio escrito; los feriados de esa semana marcados. Muestra también los aumentos programados (una regla con "desde") | "Gráfico antes que tabular"; deja ver qué regla tapa a otra sin explicar prioridades |
| R11 | **Historial de precios:** cada cambio del precio base, del precio de una variante y de una regla (alta, cambio o baja) agrega una fila con el precio, un resumen legible de la regla y quién lo hizo. No se borra (`NO_DELETE_TABLES`). Es informativo: las ventas guardan su propio precio (U8) | `09` pide el historial; editar una regla sin rastro es lo que más confunde en un reclamo |
| R12 | **Un aumento programado es una regla con fecha "desde"**: no hay otro mecanismo | Una sola forma de hacer cada cosa |
| R13 | **Combos y paquetes:** el precio es **el del combo o paquete** (base, variante o regla) más los recargos de las opciones elegidas; los precios de los productos que lo componen no cuentan. Un combo usa cantidades **por unidad**; un paquete, **por persona** o **por evento**. El recargo se multiplica igual que la cantidad (por persona: por la cantidad de personas; por evento: una vez). Un combo no lleva otro combo adentro; un paquete sí puede llevar combos | `09`, secciones 7 y 9 |
| R14 | **Paquete de evento: el precio es por persona** en esta etapa (como en Altitude). Mínimo de invitados, bonificados, acompañantes, seña, salones y días permitidos llegan con el bloque E (`event_packages`). Lo fijo por festejo es una opción **por evento** con recargo | Deja probar precios de paquetes sin construir el bloque E |
| R15 | **Motor de promociones por unidad** (4.3): cada línea se abre en unidades; las promociones se recorren **en el orden de la lista**; una promoción **que no se suma** solo toma unidades que ninguna otra tomó, y las que toma ya no reciben otra; las que **se suman** se calculan sobre lo que queda después de las anteriores. Redondeo a dos decimales **por unidad** | Así devolver una unidad (etapa 5) devuelve exactamente su parte, y el resultado no depende de cómo se cargaron las líneas |
| R16 | **N por M** ("2x1", "3x2", "10 pagan 8"): se juntan todas las unidades de los productos de la promoción, se ordenan de mayor a menor precio, se arman grupos de N y en cada grupo **las más baratas salen gratis** (N − M por grupo). Las que no completan un grupo quedan libres para otra promoción | Explicable ("en cada grupo, la más barata va de regalo") y no depende del orden de carga |
| R17 | **Promociones automáticas solamente.** Los cupones son de "después" (`09`, 6.4) | Lo que no se usa no existe |
| R18 | **Productos de una promoción:** se eligen uno por uno (con un atajo "Agregar todos los de una categoría", que los suma a la lista en ese momento). Valen para todas sus variantes. Tabla nueva `promotion_products` (el modelo no la tenía) | Explícito: un producto nuevo no entra en una promo sin que nadie lo decida |
| R19 | **"Probar precios"**: una pantalla del admin donde se arma una compra de prueba (productos, variante, cantidad u opciones del combo, día y hora de la visita, canal y momento de compra) y el **servidor** devuelve el detalle: precio de lista y de qué regla sale, cada promoción aplicada y el total. Usa exactamente el mismo cálculo que van a usar la reserva y la caja | Es la forma de que el cliente verifique su oferta sola y de probar el motor de punta a punta antes de la etapa 4 |
| R20 | **Imagen de producto y de promoción** desde la biblioteca de medios (`MediaField`), **solo con el módulo `cms` prendido**. Subir fotos sigue siendo de la biblioteca (`media.manage`). El uso de medios (`media-usage.ts`) suma productos y promociones: una foto en uso no se borra | La biblioteca ya existe y es el único lugar de los medios |
| R21 | **Bloques de la web** (detalle en CA7): **Precios y packs** (hasta 8 productos elegidos; "Desde $X" o el detalle por regla) y **Promociones** (las promociones vigentes marcadas "Mostrar en la web", hasta 8). Muestran solo nombre, descripción corta, imagen, precios, nombres de reglas y la etiqueta de la promo; nada interno | `08`, sección 2 y U10 |
| R22 | **Direcciones del admin:** `/admin/catalogo` (productos), `/admin/catalogo/nuevo`, `/admin/catalogo/[id]`, `/admin/catalogo/categorias`, `/admin/catalogo/promociones`, `/admin/catalogo/promociones/nueva`, `/admin/catalogo/promociones/[id]` y `/admin/catalogo/probar-precios`. No hay direcciones públicas nuevas | Direcciones en español (D2 de la etapa 0) |
| R23 | **Lookup `products`**: identificador, nombre y tipo (como código), sin precios. Lo usan las opciones de los combos, los productos de una promoción, "Probar precios" y el editor de bloques | Los lookups nunca devuelven dinero (`CLAUDE.md`) |

### 2.3. Diez puntos que cambian algo (decididos por el usuario el 2026-12-05)

Los diez se revisaron uno por uno. Los puntos 7 y 8 se decidieron **distinto de la propuesta**; los demás, como se proponían. Donde un punto dice "propuesta", vale como decidido.

1. **Los bloques "Precios y packs" y "Promociones" de la web se construyen acá (CA7).** Eran de la tarea 1.4 y la etapa 1 los dejó esperando al catálogo (`etapa-1-web-y-cms.md`, punto 2 de su sección 2.3). **Propuesta:** entran en esta etapa, dentro del margen; no cambian la estimación de `10`. **Aceptado.**
2. **Tipos de producto en esta etapa.** Se ofrecen **reventa**, **combo**, **servicio por tiempo** (con `bookings`) y **paquete de evento** (con `events`). Los dos últimos se cargan con nombre, precio, variantes, reglas y opciones, pero **sin su configuración propia**: la de salto (zona, franjas, personas por unidad) llega con la tarea 4.1 y la del paquete (mínimos, bonificados, salones) con el bloque E. **Con receta** espera a la entrega 2 y **gift card** al bloque G: no aparecen como opción. **Propuesta:** así; mientras tanto, un producto de salto o un paquete sin su configuración no se puede vender (la etapa 4 y el bloque E lo exigen al vender). **Aceptado.**
3. **Pausar la venta web de un producto o apagar un talle** (`09`, 7.b, punto 6: "un encargado puede…") no tiene efecto hasta que algo se venda. **Propuesta:** en esta etapa el admin lo hace desde el producto (canales y talles activos); la pantalla rápida para el encargado, con su permiso propio y con PIN, se construye en la etapa 4 junto con la reserva web, que es cuando sirve. **Aceptado** (se anota en `10`, etapa 4).
4. **Cómo se combinan las promociones** sigue sin respuesta del cliente (`18`, 2.8). **Propuesta:** se usa el valor inicial de `18` ("no se combinan; gana la de mayor prioridad", donde la prioridad es el orden de la lista) y cada promoción tiene un interruptor **"Se puede sumar con otras"**, apagado por defecto. "La que más le conviene al cliente" no se construye: si el cliente la pide, se suma después sin cambiar tablas. **Aceptado.**
5. **La regla del N por M** (R16) mezcla productos de una misma promoción: con un 2x1 en "1 hora" y "2 horas", una de 2 horas y una de 1 hora forman un grupo y la de 1 hora sale gratis. **Propuesta:** así, y se agrega a las preguntas del cliente (`18`, 2.14) como confirmación que no frena. **Aceptado.**
6. **Sin cupones** (R17): solo promociones automáticas en la entrega 1. **Aceptado.**
7. **Sede del catálogo.** La propuesta era un catálogo sin sede, como excepción a la regla de `09`, sección 1. **Decidido distinto: con sede desde ya**, con la forma que se confirmó a continuación: reglas de precio y promociones con **sede opcional** (vacía = todas las sedes); productos, variantes y categorías, con su precio base, de toda la instalación; el selector de sede solo con más de una sede activa (R2).
8. **Alícuotas de IVA.** La propuesta era una lista de siete. **Decidido distinto: solo 21 % y 10,5 %** (R7); se amplía si el contador lo pide (se agrega a `18`, 5.10). No frena.
9. **Un solo componente para reordenar.** Hoy hay **cinco** controles de subir y bajar armados en cada pantalla (preguntas frecuentes, menú de la web, bloques de una página, tarjetas y fotos de los bloques). Esta etapa necesita reordenar en cinco lugares más. **Propuesta (CA1):** crear `ReorderButtons` en `src/ui` y reemplazar los cinco que existen, con sus pruebas; toca código de la etapa 1. **Aceptado.**
10. **Paquetes con precio por persona** (R14) en esta etapa; lo demás del paquete, en el bloque E. Si el cliente tiene paquetes con precio fijo por festejo, se cargan como opción "por evento" con recargo y el bloque E decide si hace falta algo más. **Aceptado.**

### 2.4. Cuentas y accesos que tiene que crear el usuario

Ninguna. Usa la base, la biblioteca de medios y la web que ya existen.

### 2.5. Respuestas del cliente que la frenan

Ninguna. Productos y precios reales (`18`, 2.2) y medias (`18`, 2.11) son configuración; las promociones (`18`, 2.8) arrancan con el valor inicial (punto 4 de 2.3).

## 3. Orden de ejecución

Cada fila es **una rama y un commit** (`/feature-start`, `/feature-finish`). Primero lo que necesitan todos (unidades, categorías, productos), después lo que arma productos (combos y paquetes), después los precios y por último las promociones y la web, que leen todo lo anterior.

| Paso | Tarea | Qué | Tamaño |
|---|---|---|---|
| CA1 | 3.1 (parte 1) | Unidades de negocio y categorías; `ReorderButtons` (punto 9 de 2.3) | L (con CA2) |
| CA2 | 3.1 (parte 2) | Productos por tipo, variantes, IVA, imagen, canales e historial del precio base; lookup `products` | — |
| CA3 | 3.2 | Combos y paquetes: grupos y opciones, por unidad, por persona o por evento | M |
| CA4 | 3.3 | Reglas de precio, cálculo del precio y mapa de precios de la semana | M |
| CA5 | 3.4 (parte 1) | Promociones: alta, dos ventanas, orden y pausa | L (con CA6) |
| CA6 | 3.4 (parte 2) | Motor de cálculo (`quote`) y pantalla "Probar precios" | — |
| CA7 | 1.4 (pendiente) | Bloques "Precios y packs" y "Promociones" en la web | Margen (punto 1 de 2.3) |
| CA8 | Cierre | Revisión de seguridad, recorrido en celular y tablet, registro y documentos | — |

### 3.1. Permisos nuevos (se suman al catálogo en el paso que los usa)

| Permiso | Grupo | Módulo | Con PIN | Roles por defecto | Paso |
|---|---|---|---|---|---|
| `catalog.manage` | Catálogo | — | No | admin | CA1 |
| `promotions.manage` | Catálogo | — | No | admin | CA5 |

Se asignan por defecto al desplegar (mecanismo de `permission_defaults_applied`). **Al sumarlos, actualizar las listas de permisos por defecto escritas a mano en `tests/integration/staff.test.ts`** (fue la corrección después del cierre de la etapa 2).

### 3.2. Menú del sistema interno

| Entrada | Dirección | Grupo | Permiso | Módulo | Paso |
|---|---|---|---|---|---|
| Categorías | `/admin/catalogo/categorias` | Catálogo | `catalog.manage` | — | CA1 |
| Productos | `/admin/catalogo` | Catálogo | `catalog.manage` | — | CA2 |
| Promociones | `/admin/catalogo/promociones` | Catálogo | `promotions.manage` | — | CA5 |
| Probar precios | `/admin/catalogo/probar-precios` | Catálogo | `catalog.manage` | — | CA6 |

La categoría de ayuda nueva es **Catálogo** (mismo nombre que el grupo del menú).

## 4. Convenciones de esta etapa

### 4.1. Esquema físico

Todas las tablas llevan `id CHAR(26)` (ULID), las cuatro columnas de auditoría (`auditColumns()`) y, las que se archivan, `archived_at`. Tipos y estados en `VARCHAR(30)` validados con Zod (D12). Montos `DECIMAL(12,2)` como texto con `src/core/money.ts`; precios de **0,00 a 99.999.999,99**. Claves foráneas declaradas, con índice y sin borrado en cascada; si un nombre automático supera los 64 caracteres, nombre propio (lo controla la prueba estructural de la etapa 2). Las tablas van en `src/core/db/schema/catalog.ts` y `src/core/db/schema/pricing.ts`. Cada paso genera **su propia migración** (la siguiente libre de `drizzle/`, hoy `0027`) con `npm run db:generate`; los datos fijos (las cuatro unidades de negocio) entran por migración, como los textos legales de la etapa 2.

**Días de la semana** en reglas y promociones: `weekdays VARCHAR(7)`, los dígitos de los días en orden y sin repetir (1 = lunes … 7 = domingo, como `weekdayOf`): `"1234"` es lunes a jueves, `"67"` sábado y domingo, `""` ningún día. **Horas** con `TIME`, las mismas reglas que los horarios (`normalizeTime`, `validateRange`); desde y hasta van juntas o ninguna (vacías: todo el día); el tramo es **[desde, hasta)**. **Fechas** con `DATE`, inclusivas.

### 4.2. Precio que se aplica (`src/core/pricing/price.ts`, función pura)

`resolveUnitPrice({ product, variant, locationId, rules, at, holidays, timeZone })`:

1. Pasa `at` (UTC) a la fecha y la hora del negocio (`businessDate`, `localTime`).
2. Recorre las reglas **no archivadas** del producto **en el orden de la lista** y devuelve la primera que cumple todo:
   - **Sede:** la regla es de "todas las sedes" (`location_id` vacío) o de la sede de la venta.
   - **Modalidad:** la regla es de "todas las modalidades" (`product_variant_id` vacío) o de la variante pedida. Sin variante pedida, solo cuentan las de "todas".
   - **Fechas:** la fecha está entre `date_from` y `date_to` (si las tiene).
   - **Día:** según `holiday_mode` y si la fecha es feriado (`holidays`):
     - `as_weekday`: el día de la semana está en `weekdays`.
     - `include`: es feriado, **o** el día está en `weekdays`.
     - `exclude`: no es feriado **y** el día está en `weekdays`.
   - **Hora:** la hora está en [`time_from`, `time_to`) (si las tiene).
3. Sin regla: el precio de la variante (si tiene); si no, el precio base.
4. Devuelve `{ price, source: "rule" | "variant" | "base", ruleId, ruleName }`.

**Ejemplos** (producto "Cumple Jump", variantes "Sala abierta" y "Sala cerrada", base $20.000):

| Orden | Regla | Modalidad | Días | Feriado | Horas | Precio |
|---|---|---|---|---|---|---|
| 1 | Sábados y feriados | Sala cerrada | `6` | También todos los feriados | — | $32.000 |
| 2 | Sábados y feriados | Todas | `6` | También todos los feriados | — | $28.000 |
| 3 | Viernes | Todas | `5` | Como el día que cae | — | $25.000 |
| 4 | Lunes a jueves | Todas | `1234` | Nunca en feriados | — | $22.000 |

- Sala cerrada, sábado 12/12 a las 15: regla 1, $32.000. Sala abierta, mismo día: regla 2, $28.000.
- Sala abierta, lunes 7/12 a las 15 (feriado cargado): regla 2 (feriado), $28.000; la 4 no aplica porque excluye feriados.
- Domingo: ninguna regla; sin precio de variante, **base $20.000** (el mapa de la semana lo deja a la vista).
- Una regla 0 "Aumento de enero" con `date_from = 2027-01-01` y $35.000 va primero y tapa a las demás desde esa fecha.

### 4.3. Motor de promociones (`src/core/pricing/promotions.ts`, función pura)

`applyPromotions({ lines, promotions, locationId, purchasedAt, channel, holidays, timeZone })`. Cada línea trae `quantity` (entero de 1 a 500) y `unitPrice` (lo que devolvió 4.2 más los recargos por unidad o por persona de 4.4) y su `useAt` (inicio del uso; si no tiene, `purchasedAt`). Hasta 1.000 unidades por cálculo; más es un error.

1. **Unidades:** cada línea se abre en `quantity` unidades, cada una con su `remaining` (= `unitPrice`) y su lista de descuentos.
2. **Promociones que valen:** activas, no archivadas, de todas las sedes o de la sede de la venta, del canal (`channel_web` o `channel_pos`), con `purchasedAt` en [`sale_starts_at`, `sale_ends_at`) (si los tiene) y con al menos un producto. Se recorren **en el orden de la lista**.
3. **Unidades candidatas de una promoción:** de un producto de la promoción, con `useAt` dentro de la ventana de uso (fechas, días y feriado como en 4.2, y hora en [desde, hasta)), que **no fueron tomadas** por una promoción que no se suma y, si esta promoción **no se suma**, que no hayan sido tomadas por ninguna.
4. **Mínimo:** en porcentaje, monto y precio fijo, si `min_quantity` está y hay menos candidatas, la promoción no aplica.
5. **Descuento por tipo** (sobre `remaining`, redondeado a dos decimales por unidad):
   - `percent`: `remaining × percent / 100`.
   - `amount`: el menor entre `amount` y `remaining`.
   - `fixed_price`: `remaining − amount` si es positivo; si no, nada (y la unidad no queda tomada).
   - `n_for_m` (R16): candidatas ordenadas por `remaining` de mayor a menor (empates: orden de línea y de unidad); grupos = parte entera de candidatas / N; las primeras grupos × N forman los grupos de a N en ese orden; en cada grupo, las últimas N − M (las más baratas) reciben descuento igual a su `remaining`. Las del grupo que se pagan también quedan tomadas por la promoción.
6. Cada unidad con descuento (o dentro de un grupo N por M) queda **tomada** por la promoción y se resta el descuento de su `remaining`.
7. **Salida por línea:** precio de lista, cantidad, descuentos agrupados por promoción (identificador, etiqueta, nombre y monto) y total; y los totales de la compra (lista, descuentos, total). Ningún total queda negativo.

**Ejemplos:**
- 2x1 en "1 hora" ($10.000) y "2 horas" ($18.000), lunes a viernes de 10 a 15. Compra de 2 de 2 horas y 1 de 1 hora para el miércoles a las 11: orden 18.000, 18.000, 10.000; un grupo (18.000, 18.000) y la segunda sale gratis; la de 1 hora queda sin grupo. Descuento $18.000.
- La misma compra para el miércoles a las 17: fuera de la ventana de uso, sin descuento, **aunque se compre a las 10**.
- 3x2 (orden 1) y 10 % los martes (orden 2), **las dos se suman**: 3 entradas de $10.000 un martes. El 3x2 deja una gratis y toma las tres; el 10 % se calcula sobre lo que queda (10.000, 10.000, 0): 1.000 + 1.000. Descuento $12.000, total $18.000. Si el 10 % **no** se suma, no aplica (las tres ya están tomadas); si el que no se suma es el 3x2, el 10 % tampoco aplica (las tomó una que no se suma).
- 10 % con mínimo 10, 9 entradas: no aplica.

**Etiqueta** (`promotionLabel`): "2x1", "3x2", "10x8" para N por M; "20 % menos" para porcentaje; "$2.000 menos" para monto; "A $9.900" para precio fijo.

### 4.4. Combos y paquetes (`src/core/pricing/bundles.ts`, función pura)

`resolveBundleSelection({ bundle, groups, selections, units, persons })`:

- **Valida:** cada grupo tiene entre `min_choices` y `max_choices` opciones elegidas, sin repetir, todas del grupo y no archivadas. Sin elección para un grupo, se usan las opciones por defecto; si no alcanzan el mínimo, error "Falta elegir {grupo}".
- **Cantidades** de cada opción elegida: `per_unit` × unidades del combo; `per_person` × personas; `per_event` × 1.
- **Recargos:** los `per_unit` y `per_person` se suman al **precio por unidad** de la línea (por persona en un paquete); los `per_event` se suman **una vez** a la línea como extra, **sin promociones** (4.3 no los toca).
- **Devuelve:** recargo por unidad, recargo por evento y la lista de componentes (producto, variante, cantidad), que usan la reserva (etapa 4), la venta (etapa 5) y el bloque E.

Ejemplo: paquete "Cumple Jump" por persona, 15 invitados; grupo "Comida" (elegir 1): "Pizza" 1 por persona sin recargo o "Hamburguesa" 1 por persona +$1.500; grupo "Animación" (fijo): "Animador" 1 por evento; grupo "Extras" (0 a 2): "Extensión de 30 minutos" por evento +$40.000. Eligiendo hamburguesa y la extensión: precio por persona = regla + $1.500; extra por evento $40.000; componentes: 15 hamburguesas, 1 animador, 1 extensión.

### 4.5. Componentes nuevos de `src/ui`

| Componente | Qué hace | Paso |
|---|---|---|
| `ReorderButtons` | Subir y bajar un elemento de una lista, con nombres accesibles ("Subir {nombre}"), deshabilitados en los extremos. Reemplaza los cinco controles que existen (punto 9 de 2.3) | CA1 |
| `WeekdayPicker` | Siete botones redondos L M X J V S D que se prenden y apagan, con atajos "Lunes a viernes", "Fin de semana" y "Todos" | CA4 |
| `TimeRangeField` | Desde y hasta en un renglón, con "Todo el día". **Mueve ahí** los campos de hora que hoy arman `week-editor.tsx` y `calendar-manager.tsx` y los reemplaza | CA4 |
| `PriceWeekMap` | El mapa de precios de la semana (R10): una barra por día con tramos de color y precio; en celular, cada barra ocupa el ancho y el precio va dentro o debajo del tramo | CA4 |

### 4.6. Ayuda

Categoría **Catálogo**. Temas nuevos: "Unidades de negocio y categorías" (CA1), "Cargar un producto y sus variantes" (CA2), "Armar un combo o un paquete" (CA3), "Precios por día, horario y feriado" (CA4), "Promociones" (CA5), "Probar precios y promociones" (CA6). Se actualiza "Crear y publicar una página" con los dos bloques nuevos (CA7). Preguntas frecuentes nuestras, sección nueva **Precios y promociones** (CA7): "¿Los precios incluyen IVA?" y "¿Cómo se aplican las promociones?".

## 5. Plan de cada paso

### CA1. Unidades de negocio y categorías (3.1, parte 1)

- **Alcance:** unidades de negocio, categorías en dos niveles, permiso `catalog.manage`, `ReorderButtons`. **Afuera:** productos (CA2).
- **Tablas** (`catalog.ts`; una migración para el esquema y otra para los datos fijos):
  - `business_units`: `name` varchar(60) no nulo; `position` int no nulo; `archived_at`. Índice `position`. La migración de datos carga **Salto**, **Tienda**, **Eventos** y **Gastronomía** (posiciones 1 a 4) con ULID fijos escritos en `src/core/catalog/fixed-ids.ts`.
  - `product_categories`: `name` varchar(60) no nulo; `parent_id` char(26) nulo, FK `product_categories`; `default_business_unit_id` char(26) nulo, FK `business_units`; `position` int no nulo; `archived_at`. Índices (`parent_id`, `position`).
- **Núcleo** (`src/core/catalog/`): `categories.ts` (árbol, validaciones), `service.ts`.
- **Acciones** (`src/modules/catalog/actions/`, todas `catalog.manage`, transaccionales):

  | Acción | Notas |
  |---|---|
  | `saveBusinessUnit` | Crea o renombra (1 a 60 caracteres, nombre único entre las no archivadas, sin distinguir mayúsculas ni acentos) |
  | `archiveBusinessUnit` | Falla si una categoría o un producto no archivado la usa: "La usan 3 productos. Pasalos a otra unidad antes de archivarla". Queda al menos una sin archivar |
  | `reorderBusinessUnits` | Recibe la lista completa de identificadores en el nuevo orden |
  | `saveCategory` | Nombre (1 a 60, único entre hermanas no archivadas), madre opcional (**solo de primer nivel**: una subcategoría no tiene hijas), unidad por defecto opcional |
  | `archiveCategory` | Falla si tiene subcategorías o productos no archivados |
  | `reorderCategories` | Dentro de la misma madre |

- **Pantalla** `/admin/catalogo/categorias` con `Tabs`: **Categorías** (lista con sus subcategorías debajo, sangradas; cada una con `ReorderButtons`, "Editar" en `BottomSheet` y "Agregar subcategoría"; botón "Nueva categoría") y **Unidades de negocio** (lista con `ReorderButtons`, editar y archivar; arriba, una línea: "Sirven para ver las ventas por rubro y para el comprobante").
- **`ReorderButtons`** (punto 9 de 2.3): se crea y se reemplazan los controles de `faq-manager.tsx`, `navigation-manager.tsx`, `page-editor.tsx` y `block-forms.tsx` (tarjetas y fotos), sin cambiar su comportamiento. Las pruebas existentes de esas pantallas tienen que seguir pasando.
- **Aceptación:** cargar "Salto > Entradas" y "Tienda > Medias"; no se puede crear una subcategoría de una subcategoría; no se archiva una unidad en uso; el orden se guarda; las pantallas de la etapa 1 reordenan igual que antes.
- **Pruebas:** unitarias del árbol (dos niveles, nombres repetidos con acentos); integración de permisos (sin `catalog.manage` no entra ni ejecuta), de archivar en uso y del orden; prueba de componente de `ReorderButtons`; e2e a 360 px: crear categoría y subcategoría, reordenar.
- **Ayuda:** tema "Unidades de negocio y categorías".

### CA2. Productos y variantes (3.1, parte 2)

- **Alcance:** productos de los tipos del punto 2 de 2.3, variantes, IVA, imagen, canales, historial del precio base y de las variantes, lookup `products`. **Afuera:** opciones de combos (CA3), reglas (CA4).
- **Tablas** (migración nueva):
  - `products`: `name` varchar(120) no nulo; `short_description` varchar(200) nulo (tarjetas de la web); `description` text nulo (Markdown acotado de la etapa 1, hasta 4.000 caracteres: "qué incluye y qué no"); `type` varchar(30) no nulo (`resale`, `combo`, `timed_service`, `event_package`; la entrega 2 suma `recipe` y el bloque G `gift_card`); `category_id` FK no nulo; `business_unit_id` FK no nulo; `base_price` decimal(12,2) no nulo; `vat_rate` varchar(10) no nulo, por defecto `'21'` (R7); `sku` varchar(40) nulo, **único** (código interno opcional); `image_media_id` char(26) nulo, FK `media_assets`; `sell_web` boolean no nulo, por defecto falso; `sell_pos` boolean no nulo, por defecto verdadero; `position` int no nulo; `archived_at`. Índices: (`category_id`, `position`), `business_unit_id`, `type`, `name`.
  - `product_variants`: `product_id` FK no nulo; `name` varchar(60) no nulo; `price` decimal(12,2) **nulo** (vacío: usa el precio del producto); `is_active` boolean no nulo, por defecto verdadero (apagar un talle sin borrarlo); `position` int no nulo; `archived_at`. Índice (`product_id`, `position`).
  - `product_price_history` (en `NO_DELETE_TABLES`, se actualiza `docs/operacion/alta-de-instancia.md`): `product_id` FK no nulo; `product_variant_id` FK nulo; `price_rule_id` char(26) nulo (la FK la agrega CA4, cuando existe la tabla); `change` varchar(30) no nulo (`base`, `variant`, `rule_created`, `rule_updated`, `rule_archived`); `price` decimal(12,2) nulo; `summary` varchar(250) no nulo ("Precio base", "Talle M", "Sábados y feriados · Sala cerrada"). Índice (`product_id`, `created_at`).
- **Reglas:**
  - Tipos por módulo (R1): `timed_service` solo con `bookings` prendido y `event_package` solo con `events`. Con el módulo apagado, sus productos **no aparecen** en la lista ni se pueden editar ni crear (la acción lo valida, no solo la pantalla).
  - El tipo no cambia después de creado (R6).
  - Variantes: hasta 20 por producto, nombre único dentro del producto (sin distinguir mayúsculas ni acentos), solo en `resale`, `timed_service` y `event_package` (un combo se arma con sus grupos). En la pantalla, "Modalidades" para un paquete y "Variantes" para el resto (con la ayuda "por ejemplo, talles o sabores").
  - Unidad de negocio: al elegir la categoría se completa con su unidad por defecto (editable).
  - Imagen solo con el módulo `cms` (R20). La pantalla del producto lee las fotos de la biblioteca en el servidor para el `MediaPicker`.
  - Cada cambio del precio base o del precio de una variante agrega una fila al historial **en la misma transacción**; si el precio no cambió, no.
  - Archivar un producto lo saca de la venta y de los bloques de la web; las ventas viejas no cambian (U8). Un producto archivado se puede **restaurar**.
- **Acciones** (`catalog.manage`, transaccionales e idempotentes las de alta; `invalidatesWebContent: true` en todas las que cambian lo que muestra la web):

  | Acción | Notas |
  |---|---|
  | `createProduct` | Producto y sus variantes iniciales en una sola transacción; primera fila del historial |
  | `updateProduct` | Todo menos el tipo |
  | `archiveProduct`, `restoreProduct` | Restaurar falla si su categoría o su unidad están archivadas |
  | `saveVariant`, `archiveVariant`, `reorderVariants`, `setVariantActive` | La variante tiene que ser del producto indicado |
  | `reorderProducts` | Dentro de una categoría |

  **Validaciones:** nombre 1 a 120; descripción corta hasta 200; descripción con el esquema de la etapa 1 (sin `<script>` ni `javascript:`); precio de 0 a 99.999.999,99 con dos decimales como máximo; `sku` hasta 40 letras, números, guiones o puntos, único; IVA de la lista; categoría y unidad no archivadas.
- **Lookup `products`** (R23): identificador, nombre y `code` = tipo; sin archivados; respeta los tipos con módulo apagado; búsqueda por nombre o `sku`.
- **Pantallas:**
  - `/admin/catalogo`: `SearchBar` (nombre o código) y `ListFilters` (categoría, tipo, "Archivados"); `CardList` agrupada por categoría con imagen chica, nombre, tipo como `StatusBadge`, precio base ("Desde $X" si tiene variantes con otro precio) y los canales ("Web", "Local"). Botón "Nuevo producto".
  - `/admin/catalogo/nuevo`: primero el tipo, en tarjetas grandes con una línea cada una ("Producto: medias, gaseosas, cualquier cosa que se vende tal cual", "Combo: varias cosas juntas a un precio", "Salto: una entrada por tiempo", "Paquete de evento: un cumpleaños o un evento por persona"); después un solo formulario: nombre, categoría, unidad, precio ("con IVA incluido"), IVA (plegado, 21 % por defecto), canales ("Se vende en la web", "Se vende en el local"), variantes (filas con nombre y precio opcional: "vacío = mismo precio"), descripción corta, descripción e imagen plegadas.
  - `/admin/catalogo/[id]` con `Tabs`: **Datos**, **Variantes** (o **Modalidades**), **Contenido** (solo combos y paquetes, CA3), **Precios** (CA4) e **Historial** (lista de cambios: fecha, qué, precio y quién).
- **Aceptación:** cargar "Medias" (Tienda, $3.500, talles S, M y L, en web y local); el talle M a $4.000 queda en el historial; con `events` apagado no se puede crear un paquete ni por la acción; archivar y restaurar; el lookup no devuelve precios.
- **Pruebas:** unitarias de validación (precio, `sku`, IVA, variantes por tipo); integración de alta con variantes (y **cortada a propósito**: no queda nada), historial (cambia y no cambia), tipos con módulo apagado, permisos, lookup (campos que devuelve, sin archivados), invalidación de la caché de la web; e2e a 360 y 768 px: cargar medias con talles y cambiar un precio.
- **Ayuda:** tema "Cargar un producto y sus variantes".

### CA3. Combos y paquetes (3.2)

- **Tablas** (migración nueva):
  - `bundle_groups`: `bundle_product_id` FK `products` no nulo; `name` varchar(60) no nulo ("Principal", "Bebida"); `min_choices` int no nulo; `max_choices` int no nulo; `position` int no nulo; `archived_at`. Índice (`bundle_product_id`, `position`).
  - `bundle_group_options`: `bundle_group_id` FK no nulo; `product_id` FK no nulo; `product_variant_id` FK nulo (variante fija; vacío: la variante se elige al vender o al entregar, como el talle de las medias); `quantity` decimal(10,3) no nulo; `quantity_basis` varchar(30) no nulo (`per_unit`, `per_person`, `per_event`); `surcharge` decimal(12,2) no nulo, por defecto 0; `is_default` boolean no nulo, por defecto falso; `position` int no nulo; `archived_at`. Índice (`bundle_group_id`, `position`), índice `product_id`.
- **Reglas** (R13):
  - Solo los productos `combo` y `event_package` tienen grupos; hasta 12 grupos y 20 opciones por grupo.
  - `0 ≤ min_choices ≤ max_choices ≤` opciones no archivadas del grupo, y `max_choices ≥ 1`. Un grupo con una opción y mínimo y máximo 1 se muestra como **"Incluido"**.
  - Cantidad de 0,001 a 9.999; recargo de 0 a 99.999.999,99.
  - Base de la cantidad: en un combo, siempre `per_unit` (la pantalla no la pregunta); en un paquete, `per_person` o `per_event`.
  - Qué puede ser opción: en un combo, productos `resale` y `timed_service`; en un paquete, además `combo`. Nunca el mismo producto, un `event_package` ni un producto archivado.
  - Opciones por defecto: hasta `max_choices`; si el grupo tiene mínimo, conviene marcar tantas como el mínimo (la pantalla avisa si no).
  - Archivar un producto que es opción de un combo activo: se archiva igual y el combo muestra el aviso "Una opción ya no se vende" hasta que se saque.
- **Núcleo:** `src/core/pricing/bundles.ts` (4.4) y `src/core/catalog/bundles.ts` (validación del armado).
- **Acciones** (`catalog.manage`, transaccionales, `invalidatesWebContent: true`): `saveBundleGroup`, `archiveBundleGroup`, `reorderBundleGroups`, `saveBundleOption`, `archiveBundleOption`, `reorderBundleOptions`. Cada una verifica que el grupo y la opción sean del producto indicado.
- **Pantalla:** pestaña **Contenido** del producto: un resumen arriba en una frase ("Elegí 1 principal entre 3 · Incluye 1 animador por evento · Hasta 2 extras") y debajo una tarjeta por grupo con su nombre, "Elegir de 1 a 1" (o "Incluido"), sus opciones (producto con `LookupSelect` de `products`, variante opcional, cantidad, "por persona" o "por evento" en paquetes, recargo, "Por defecto") y `ReorderButtons`. Botones "Agregar grupo" y "Agregar algo incluido" (atajo: grupo de una opción, mínimo y máximo 1).
- **Aceptación:** armar un combo "Salto + medias" (salto incluido, medias incluidas con talle a elegir al entregar) y el paquete del ejemplo de 4.4; un grupo con mínimo mayor que sus opciones no se guarda; `resolveBundleSelection` da las cantidades y recargos del ejemplo.
- **Pruebas:** unitarias de `resolveBundleSelection` (por unidad, por persona, por evento, defaults, mínimo sin cumplir, opción de otro grupo, repetida) y de la validación del armado; integración de permisos, pertenencia de grupos y opciones, tipos permitidos como opción, archivado; e2e a 360 px: armar un combo con un grupo incluido y uno a elegir.
- **Ayuda:** tema "Armar un combo o un paquete".

### CA4. Reglas de precio y mapa de la semana (3.3)

- **Tabla** `price_rules` (migración nueva; agrega también la FK de `product_price_history.price_rule_id`): `product_id` FK no nulo; `location_id` FK `locations` nulo (vacío: todas las sedes, R2); `product_variant_id` FK nulo (vacío: todas las modalidades); `name` varchar(60) no nulo (lo ve el cliente en la web: "Lunes a jueves"); `weekdays` varchar(7) no nulo, por defecto `'1234567'`; `time_from`, `time_to` time nulos; `date_from`, `date_to` date nulos; `holiday_mode` varchar(30) no nulo, por defecto `as_weekday` (`as_weekday`, `include`, `exclude`); `price` decimal(12,2) no nulo; `position` int no nulo; `archived_at`. Índices (`product_id`, `position`) y `location_id`.
- **Reglas:**
  - La sede, si está, tiene que estar activa y no archivada.
  - Hasta 30 reglas por producto, en todos los tipos (un combo también puede costar más el fin de semana).
  - `weekdays` vacío solo con `holiday_mode = include` ("Solo feriados").
  - Horas y fechas según 4.1; `date_from ≤ date_to`.
  - La variante tiene que ser del producto y no estar archivada.
  - Cada alta, cambio y baja de una regla agrega una fila al historial (R11) con el resumen que arma `describeRule` ("Sábados y feriados · Sala cerrada · de 10 a 14 · desde el 01/01/2027"; con más de una sede activa, suma "· Sede Centro").
- **Núcleo:** `src/core/pricing/price.ts` (4.2), `src/core/pricing/window.ts` (la "ventana de uso", compartida con las promociones: fechas, días, feriado y horas; `matchesWindow` y `describeWindow`), `src/core/pricing/week-map.ts` (`buildWeekMap`: para una semana y una modalidad, los tramos de cada día con el precio y de dónde sale; las horas del mapa van del menor horario de apertura al mayor cierre de las sedes activas, o de 08:00 a 24:00 si no hay horarios cargados; cada tramo cambia donde cambia el precio).
- **Acciones** (`catalog.manage`, transaccionales, `invalidatesWebContent: true`): `savePriceRule`, `archivePriceRule`, `reorderPriceRules`. Consulta `getWeekMap` (`catalog.manage`, solo lectura).
- **Pantalla:** pestaña **Precios** del producto:
  1. Arriba, el **mapa de la semana** (`PriceWeekMap`): `DateField` para elegir la semana, `Select` de sede si hay más de una activa, `Select` de modalidad si tiene variantes, una barra por día (con "Feriado: {nombre}" si corresponde) y los tramos de color con su precio. Tocar un tramo dice "Regla «Viernes»" o "Precio base".
  2. Debajo, la **lista de reglas** en orden, con `ReorderButtons` y la frase "Se usa la primera de la lista que coincide; si ninguna coincide, el precio base ($20.000)". Cada regla en una tarjeta: nombre, precio, resumen de la ventana y la modalidad.
  3. "Nueva regla" abre un `BottomSheet`: nombre, sede ("Todas las sedes" o una; **solo si hay más de una sede activa**), modalidad ("Todas" o una), `WeekdayPicker`, feriados (las tres opciones de R9 en palabras), `TimeRangeField`, fechas desde y hasta (plegadas: "Solo entre estas fechas"), precio.
  - **Componentes:** `WeekdayPicker`, `TimeRangeField` (y su reemplazo en horarios y feriados) y `PriceWeekMap` (4.5).
- **Aceptación:** cargar el ejemplo de 4.2 y que el mapa muestre sábado y el feriado a $28.000 (sala abierta) y el domingo con el precio base; mover "Lunes a jueves" arriba de "Sábados y feriados" no cambia nada (no se pisan) y mover una regla general arriba de una de modalidad sí (el mapa lo muestra); una regla con "desde" aparece solo en las semanas siguientes; las pantallas de horarios y feriados funcionan igual con `TimeRangeField`.
- **Pruebas:** unitarias de `resolveUnitPrice` (todos los ejemplos de 4.2, borde de hora `[desde, hasta)`, feriado en las tres opciones, fechas inclusivas, sin variante pedida, regla de otra sede y de todas las sedes, regla archivada, horario de verano: no hay en Argentina, pero la conversión usa la zona del negocio), de `matchesWindow`, de `describeRule` y de `buildWeekMap`; integración de permisos, historial de reglas, pertenencia de la variante, invalidación de caché; e2e a 360 y 768 px: cargar dos reglas y ver el mapa.
- **Ayuda:** tema "Precios por día, horario y feriado" (incluye "Para programar un aumento, cargá una regla con fecha desde").

### CA5. Promociones (3.4, parte 1)

- **Tablas** (migración nueva):
  - `promotions`: `location_id` FK `locations` nulo (vacío: todas las sedes, R2); `name` varchar(80) no nulo (se ve en la web y en el detalle de la compra); `public_description` varchar(200) nulo; `image_media_id` FK `media_assets` nulo; `show_on_web` boolean no nulo, por defecto falso; `type` varchar(30) no nulo (`n_for_m`, `percent`, `amount`, `fixed_price`); `buy_quantity` int nulo (N); `pay_quantity` int nulo (M); `percent` decimal(5,2) nulo; `amount` decimal(12,2) nulo (monto de descuento por unidad o precio fijo); `min_quantity` int nulo; `channel_web` boolean no nulo, por defecto verdadero; `channel_pos` boolean no nulo, por defecto verdadero; ventana de uso: `weekdays` varchar(7) no nulo, por defecto `'1234567'`, `time_from`, `time_to` time nulos, `use_date_from`, `use_date_to` date nulos, `holiday_mode` varchar(30) no nulo, por defecto `as_weekday`; ventana de venta: `sale_starts_at`, `sale_ends_at` datetime(3) nulos; `combinable` boolean no nulo, por defecto falso; `is_active` boolean no nulo, por defecto verdadero (pausa); `position` int no nulo; `archived_at`. Índices `position`, (`is_active`, `archived_at`), `location_id`.
  - `promotion_products` (R18): `promotion_id` FK no nulo; `product_id` FK no nulo. Único (`promotion_id`, `product_id`); índice `product_id`.
- **Validaciones por tipo:** `n_for_m`: `2 ≤ N ≤ 50` y `1 ≤ M < N` (sin `percent` ni `amount`); `percent`: de 0,01 a 100; `amount` y `fixed_price`: de 0,01 a 99.999.999,99; `min_quantity` de 2 a 500, solo en porcentaje, monto y precio fijo. Al menos un canal y al menos un producto para **activarla** (se puede guardar en pausa sin productos). Ventana de uso como 4.1; `sale_starts_at < sale_ends_at` (se cargan en hora del negocio con `fromLocalInput`). Hasta 100 productos por promoción.
- **Estado que se muestra** (`promotionStatus`, puro): **Pausada** (`is_active` falso), **Vencida** (pasó `sale_ends_at` o `use_date_to`), **Programada** (no llegó `sale_starts_at` ni, si no hay ventana de venta, `use_date_from`), **Activa**. Las vencidas se pueden archivar.
- **Acciones** (`promotions.manage`, transaccionales, idempotente el alta, `invalidatesWebContent: true`; todas registran en `audit_log` qué cambió, porque cambian lo que se cobra): `createPromotion`, `updatePromotion`, `setPromotionActive`, `archivePromotion`, `reorderPromotions`, `setPromotionProducts` (lista completa), `addCategoryToPromotion` (suma los productos no archivados de una categoría y sus subcategorías en ese momento).
- **Pantallas:**
  - `/admin/catalogo/promociones`: `ListFilters` por estado (por defecto "Activas y programadas"); `CardList` en el orden de la lista, con `ReorderButtons` y la frase "Si dos promociones valen para lo mismo, se aplica la de más arriba; las que «se suman» se aplican además". Cada tarjeta: etiqueta grande ("2x1"), nombre, `StatusBadge` del estado, resumen de las dos ventanas ("Para saltar de lunes a viernes de 10 a 15 · A la venta hasta el 31/12") y canales.
  - `/admin/catalogo/promociones/nueva` y `/[id]`: un formulario en cuatro bloques, en este orden: **Qué descuento** (tipo en tarjetas grandes: "Lleva N, paga M", "Porcentaje", "Monto de descuento", "Precio especial", y sus valores; mínimo plegado), **En qué productos** (lista con `LookupSelect`, quitar, y "Agregar todos los de una categoría"), **Cuándo vale** (ventana de uso: `WeekdayPicker`, `TimeRangeField`, feriados y fechas de la visita; arriba, la frase "Se mira el día y la hora en que se usa, no cuándo se compra") y **Cuándo se puede comprar** (desde y hasta, opcionales), más **Canales**, **Sede** ("Todas las sedes" o una; solo si hay más de una sede activa), "Se puede sumar con otras" y **En la web** (mostrar, descripción e imagen con el módulo `cms`). Botones "Guardar", "Pausar" o "Activar".
- **Aceptación:** cargar un 2x1 de lunes a viernes de 10 a 15 para "1 hora" y "2 horas", a la venta todo diciembre; pausarla y activarla; reordenar; un 3x5 no se guarda; sin productos no se activa; con `promotions.manage` y sin `catalog.manage` se carga una promoción (el selector de productos funciona con el lookup).
- **Pruebas:** unitarias de validación, `promotionStatus` y `promotionLabel`; integración de permisos, auditoría, `addCategoryToPromotion`, idempotencia del alta, invalidación de caché; e2e a 360 px: cargar el 2x1 y verlo "Programada" o "Activa".
- **Ayuda:** tema "Promociones".

### CA6. Motor de cálculo y "Probar precios" (3.4, parte 2)

- **Núcleo:** `src/core/pricing/promotions.ts` (4.3) y `src/core/pricing/quote.ts`:
  - `quote(input)` (pura): por cada línea resuelve el precio (4.2), los recargos del combo o paquete (4.4) y después las promociones (4.3). Entrada: líneas (`productId`, `variantId` opcional, `quantity` o `persons` en un paquete, selección de opciones, `useAt` opcional), `locationId` (la sede de la venta, obligatoria), `purchasedAt`, `channel` (`web` o `pos`) y los datos ya leídos (productos, variantes, grupos, reglas, promociones, feriados, zona). Salida: por línea, producto y variante, precio por unidad y su origen (regla, variante o base, con el nombre de la regla), recargos, componentes, descuentos por promoción, total; totales de la compra.
  - **Errores claros** (no excepciones mudas): producto archivado, que no se vende en ese canal ("No se vende por la web"), variante que no es del producto o apagada, opción inválida, más de 1.000 unidades.
- **Servidor** (`src/modules/catalog/pricing.ts`): `quoteCart(db, input)` lee de la base **solo** lo que necesita la compra (productos de las líneas, sus variantes, grupos y opciones, las reglas de todas las sedes y de la sede de la venta, las promociones que pueden aplicar en esa sede y los feriados de las fechas de uso) y llama a `quote`. **Es la única forma de calcular un precio para cobrar**: la usan esta pantalla y, desde la etapa 4, la reserva y la caja. Una prueba estructural verifica que nada fuera de `src/core/pricing` y `src/modules/catalog/pricing.ts` importe `applyPromotions` ni `resolveUnitPrice`.
- **Acción** `quotePreview` (`catalog.manage`, solo lectura, con límite de pedidos de 60 por minuto): recibe la compra de prueba y devuelve el resultado de `quoteCart`.
- **Pantalla** `/admin/catalogo/probar-precios`: arriba "Para cuándo" (fecha y hora de la visita, por defecto mañana a las 11), "Sede" (solo si hay más de una activa; si no, la única), "Canal" (Web o Local) y, plegado, "Momento de la compra" (por defecto, ahora); después las líneas ("Agregar producto": `LookupSelect`, variante, cantidad o invitados, y para combos y paquetes sus grupos con las opciones como en el combo, con las por defecto marcadas). El resultado, en tarjetas: por línea, "Precio $28.000 (regla «Sábados y feriados»)", cada promoción con su etiqueta y monto, y el total; abajo, total y "Ahorro". Se recalcula al tocar "Calcular" (no en cada tecla).
- **Aceptación:** los cuatro ejemplos de 4.3 y el de 4.4 dan lo mismo en la pantalla que en las pruebas unitarias; cambiar solo el momento de compra fuera de la ventana de venta saca la promo; cambiar la hora de la visita fuera de la ventana de uso también; un producto que no se vende por la web da el error claro con canal Web.
- **Pruebas:** unitarias de `applyPromotions` (todos los ejemplos de 4.3; N por M con resto; empate de precios; precio fijo mayor que el precio; monto mayor que el precio; dos que se suman en orden; canal; ventana de venta en el borde; feriado; tope de unidades) y de `quote` (paquete con recargos por persona y por evento, extra por evento sin promo); integración de `quoteCart` contra la base (lee lo justo y da lo mismo que `quote`) y de permisos; prueba estructural del punto de entrada único; e2e a 360 y 768 px: probar el 2x1 dentro y fuera de horario.
- **Ayuda:** tema "Probar precios y promociones".

### CA7. Bloques de precios y promociones en la web (pendiente de la tarea 1.4)

- **Bloques nuevos** en `src/core/web/blocks.ts` (versión 1, `draft` y `publish`, sin migraciones de esquema):
  - `products` ("Precios y packs"): `heading` (hasta 80), `productIds` (1 a 8 al publicar; hasta 8 en borrador), `priceDisplay` (`from` o `detail`), `locationId` (opcional; el selector aparece solo con más de una sede activa: vacío muestra las reglas de todas las sedes; con una sede, también las de esa sede), `buttonText` (hasta 30) y `buttonTarget` (link seguro), juntos o ninguno.
  - `promotions` ("Promociones"): `heading` (hasta 80), `intro` (hasta 160), `locationId` como en el bloque anterior, `buttonText` y `buttonTarget` como arriba.
- **Qué muestran** (`src/modules/web/catalog-blocks.ts`, leído con `cachedContent`):
  - **Precios y packs**, por producto no archivado (los archivados se saltean en la web y el editor avisa "Este producto ya no se vende"): imagen, nombre, descripción corta y precio:
    - `from`: "Desde $X", con X el menor entre el precio base, los precios de variantes activas y los de las reglas no archivadas que no terminaron (`date_to` vacío o desde hoy); si todos son iguales, "$X".
    - `detail`: una fila por regla no archivada y no terminada ("Lunes a jueves: $22.000"; con modalidad, agrupadas por modalidad), más "Otros días y horarios: $X" **solo si** el precio base aparece en el mapa de la semana actual (`buildWeekMap`).
    - Debajo, "Precios finales con IVA incluido".
  - **Promociones:** las promociones **activas** (estado de CA5) con "Mostrar en la web", en el orden de la lista, hasta 8: etiqueta, nombre, descripción, imagen y el resumen de la ventana de uso (`describeWindow`). Sin ninguna, el bloque no se muestra.
- **Solo datos públicos:** las vistas que llegan a la página tienen nombre, descripción corta, imagen, precios, nombres de reglas y modalidades, etiqueta y resumen; nunca `sku`, IVA, canales, orden ni identificadores de reglas. Una prueba lo verifica sobre el objeto que recibe `PageBlocks`.
- **Caché:** las acciones de CA2 a CA5 ya vacían la caché (`invalidatesWebContent`). El inicio y el fin de una promoción se ven solos porque el estado se calcula al dibujar (con la caché de 30 s, como los banners).
- **Medios en uso** (R20): `media-usage.ts` suma `products.image_media_id` y `promotions.image_media_id`; borrar una foto que usa un producto falla con "La usa el producto «Medias»".
- **Editor:** formularios de los dos bloques en `block-forms.tsx` (productos con `LookupSelect` de `products` y `ReorderButtons`); vista previa como el resto.
- **Ayuda:** se actualiza "Crear y publicar una página" (los dos bloques). Preguntas frecuentes nuestras (sección **Precios y promociones**, sin módulo): "¿Los precios incluyen IVA?" ("Sí. Todos los precios que ves en la web son finales, con IVA incluido") y "¿Cómo se aplican las promociones?" ("Se aplican solas cuando comprás para un día y un horario en que valen; no hace falta ningún código. Lo que cuenta es el día y la hora de la visita, no cuándo comprás. Antes de pagar ves el descuento").
- **Aceptación:** una página con "Precios y packs" muestra "Desde $22.000" y, en detalle, las reglas del ejemplo; cambiar un precio se ve al instante en la web; una promoción programada aparece sola cuando empieza; un producto archivado desaparece del bloque.
- **Pruebas:** unitarias de los esquemas de los dos bloques y de "Desde" y "Detalle" (con y sin precio base en el mapa); integración de la vista pública (solo campos públicos), de la caché al cambiar un precio y de medios en uso; e2e a 360 px: publicar una página con los dos bloques y verla.

### CA8. Cierre

Revisión de seguridad **del código nuevo** (`14`, secciones 3, 5 y 7), con foco en: que **todo precio y descuento se calcule en el servidor** con `quoteCart` (prueba estructural de CA6); `authorize`, permiso y módulo en cada acción (tipos con módulo apagado incluidos); que el lookup y los bloques públicos no expongan nada interno; validación de montos (sin negativos, sin más de dos decimales, sin desbordar `DECIMAL(12,2)`); el texto enriquecido de las descripciones (sin `<script>` ni `javascript:`); los límites (unidades por cálculo, reglas por producto, productos por promoción); la auditoría de las promociones; `NO_DELETE_TABLES` con `product_price_history`. Recorrido de todas las pantallas nuevas a 360 px y 768 px, sumándolas a la prueba de "todas las pantallas sin desborde". **La suite completa la corre el usuario** al cerrar; durante la ejecución, cada paso corre las pruebas de lo que toca, más lint, tipos, formato y `db:check`. Registro del cierre en este documento, con los tiempos de cada paso.

**Documentos que se actualizan al cerrar** (o en el paso que corresponda): `09` (columnas físicas que difieran del modelo; `promotion_products`; tipos por etapa en la 7; la sede opcional de reglas y promociones ya quedó en la 6.4; `product_price_history` como evidencia que no se borra), `14` (estado de la etapa 3), `15` (permisos de la etapa 3 en la sección 7), `17` (3.3, preguntas cargadas), `18` (2.8, 2.14 y 5.10 ya anotadas el 2026-12-05; se actualizan si cambia algo al ejecutar), `08` (bloques de precios y promociones construidos), `docs/operacion/alta-de-instancia.md` (`NO_DELETE_TABLES`, en CA2), `10` y `CLAUDE.md` (estado).

> **Registro del cierre (2026-12-05).**
>
> - **Qué se entregó:** los ocho pasos (CA1 a CA8), una rama y un commit por paso, seis migraciones (`0027` a `0032`, una de ellas de datos: las cuatro unidades de negocio), dos permisos (sección 3.1), cuatro entradas del menú (sección 3.2), seis temas de ayuda nuevos y uno actualizado, dos preguntas frecuentes nuestras nuevas y los componentes `ReorderButtons`, `WeekdayPicker`, `TimeRangeField` y `PriceWeekMap` (más `FoldSection`, ver abajo).
> - **Revisión de seguridad hecha:** `etapa-3-revision-de-seguridad.md` (2 hallazgos corregidos con su prueba; 5 riesgos aceptados o a confirmar, entre ellos el de la etapa 0: el usuario de base de la app no ve las tablas nuevas hasta repetir su paso del alta).
> - **Pruebas:** cada paso corrió las suyas (unitarias, de componente, de integración y de punta a punta a 360 y 768 px) más lint, tipos, formato y `db:check`. Al cerrar: todas las unitarias y estructurales (562), las de integración del catálogo y de la web que toca la etapa, y las de punta a punta de la etapa 3 junto con las del personal y la web, en celular y en escritorio: 72 de 72 (38 de la etapa 3 y 34 del personal y la web; una primera corrida falló en la prueba de la etapa 0 del menú de celular, ver CA1 abajo). Integración de lo que tocó la etapa: 258 de 258 (21 archivos). **La suite completa la corre el usuario.**
> - **Node:** todos los chequeos corrieron con Node 26.
> - **Tiempos (calibración):** commits de los pasos de 12:48 (CA1) a 13:45 (CA7), más el cierre; incluye esperas de compilación de las pruebas de punta a punta. Como en las etapas anteriores, no se abre por tamaño sin las horas del usuario.
>
> - **Suite completa (2026-12-05, corrida por Claude a pedido del usuario):** Vitest completo 1.086 de 1.086 (135 archivos). Playwright completo, celular y escritorio: la primera corrida dio 120 de 124; las 4 fallas eran pruebas frágiles que solo aparecen cuando las dos corridas comparten la base, ninguna del código de la etapa 3: el ayudante del segundo factor elegía el código del paso de tiempo anterior (vencía al cruzar el límite de 30 segundos), dos pruebas del portal buscaban el nombre del chico y también encontraban "Falta firmar el consentimiento de…" (la corrida de celular ya había publicado el deslinde) y la de textos legales veía "vigente desde el" de la versión anterior antes de que se publicara la nueva. Se corrigieron en las pruebas; la segunda corrida dio 124 de 124.
>
> - **Decisiones confirmadas por el usuario (2026-12-05):** (1) las entradas del Catálogo quedan **después de Auditoría** en el menú; (2) **solo se archivan las promociones vencidas**, como dice el plan; (3) se aprueban `FoldSection` y `formatMoney`; (4) un grupo de un combo **se crea con su primera opción**. Ninguna cambia el código. Con esto la etapa 3 queda cerrada.
>
> **Lo que cambió respecto del plan al ejecutar (todo dentro de lo aprobado, salvo lo marcado "a confirmar"):**
>
> - **CA1:** la clave foránea de la unidad por defecto de una categoría tiene **nombre propio** (la automática superaba los 64 caracteres). `ReorderButtons` reemplaza seis controles (las secciones y las preguntas de las preguntas frecuentes cuentan por separado) y suma `moveItem`, que reemplaza las tres funciones de mover iguales de la etapa 1. Las pruebas conservan las cuatro unidades entre casos (como los roles). Decidido en la ejecución: las entradas del Catálogo van **después de Auditoría** en el menú (posiciones 41 a 44; en celular quedan en "Más" y la barra de abajo sigue como antes: en un primer momento iban antes de Personal y lo sacaban de la barra, lo detectó la prueba de la etapa 0 al cerrar; **confirmado** el lugar); una subcategoría nueva propone la unidad de su categoría; "Archivar" una categoría está dentro de "Editar".
> - **CA2:** **dos errores de Zod 4** que encontraron las pruebas: un valor por defecto vacío no pasa por la transformación (un código interno vacío habría chocado con el índice único; se usa `prefault`). **Componente nuevo `FoldSection`** (lo plegado del formulario), que reemplaza también el `<details>` armado a mano del historial de marketing; **`formatMoney`** en `src/core/money.ts` (no había cómo mostrar un monto). Los lookups reciben la consulta de módulos (para ocultar los tipos apagados). Con `cms` apagado, la imagen de un producto se conserva. En la lista, los productos de una categoría archivada se ven en "Categoría archivada" y las flechas de orden aparecen solo sin buscar ni filtrar.
> - **CA3:** un grupo **se crea con su primera opción** (así nunca queda con menos opciones que su mínimo) y su última opción no se quita (se archiva el grupo); "Agregar algo incluido" usa el nombre del producto como nombre del grupo. `LookupSelect` suma dos filtros opcionales (por código y para excluir identificadores). El `refine` de Zod 4 corre aunque falle el formato: se protegieron las cantidades. El recargo vacío de la pantalla vale 0.
> - **CA4:** el mapa de la semana se pide con una acción de solo lectura (`getWeekMap`) al cambiar semana, sede o modalidad. Sin modalidad elegida, el mapa usa solo las reglas de «Todas» (como el cálculo sin variante pedida).
> - **CA5:** las etiquetas usan `formatMoney` ("$ 2.000 menos", "A $ 9.900", con espacio). Una promoción guardada cambia sus productos al momento ("Agregar todos los de una categoría" solo en una guardada); una nueva se guarda "y activa" o "en pausa". Se respetó "solo las vencidas se archivan" (**confirmado:** no se archivan las pausadas). La subida y bajada en la lista filtrada cambia de lugar con la vecina que se ve.
> - **CA6:** "Probar precios" usa una sola hora de visita para todas las líneas y una acción de lectura para las variantes y los grupos del producto elegido.
> - **CA7:** el uso de medios del catálogo cuenta también los productos y promociones **archivados** (siguen apuntando a la foto). La prueba de la etapa 1 de preguntas frecuentes que suponía una sola sección visible se ajustó a la sección nueva "Precios y promociones".
> - **CA8:** prueba estructural de las pantallas del catálogo (S1) y tope de grupos en "Probar precios" (S2); recorrido de las pantallas nuevas en tamaño tablet (`catalog-screens.spec.ts`).

## 6. Qué queda afuera de la etapa 3

- **Configuración de salto** (`jump_products`: zona, franjas, personas por unidad, uso exclusivo): tarea 4.1.
- **Configuración del paquete** (`event_packages`: mínimos, bonificados, acompañantes, seña, salones, días permitidos, regalo): bloque E.
- **Pausa rápida** de la venta web y de talles para el encargado, con permiso propio y PIN: etapa 4 (punto 3 de 2.3).
- **Descuentos inmediatos** con topes por rol: tarea 4.6. **Cupones:** después.
- **Recalcular al reprogramar** (`18`, 2.6): tarea 4.7 (usa `quoteCart`).
- **Fotos del momento en la venta** y la venta en sí: etapa 5.
- **Tipos con receta y gift card**, **modificadores**, **sector de producción**, **stock** (`stock_item_id`) y **código de barras**: entrega 2 y bloques B y G.
- **Importar productos por planilla** y **precio base por sede** (las reglas y las promociones ya admiten sede, R2): no pedidos; se suman si hacen falta.
- **"La promo que más le conviene al cliente"** y los avisos tipo "sumá una más y llevás 3x2": no se construyen (punto 4 de 2.3).

## 7. Confirmado por el usuario (2026-12-05)

1. **Las propuestas R1 a R23** de la sección 2.2, todas como se proponían (R2 y R7 con la forma que tomaron en los puntos 7 y 8).
2. **Los diez puntos de la sección 2.3**: ocho como se proponían; el 7 (reglas de precio y promociones **con sede opcional**) y el 8 (**IVA solo 21 % y 10,5 %**), distinto de la propuesta.
3. **El orden de la sección 3**, completo (CA1 a CA8).
4. **La estimación de `10` se mantiene** (2 L y 2 M, ≈ 1,3 semanas); los bloques de la web (CA7) y `ReorderButtons` entran en el margen.

Las decisiones de este plan se pasaron a los documentos que corresponden: precios y promociones a `09` (6.4), permisos a `15` (7), preguntas a `18` (2.8, 2.14 y 5.10), la pausa del encargado a `10` (etapa 4) y la decisión a `00` (3).
