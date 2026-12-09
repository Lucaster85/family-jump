# Etapa 4: reservas y aforo. Plan de ejecución

> **Plan aprobado por el usuario** (escrito y aprobado completo el 2026-12-05). Todavía no se ejecutó. La regla del proyecto es que sin plan de ejecución revisado Sonnet no decide nada por su cuenta (`10`, sección 1.c). Baja a detalle las 10 tareas de la etapa 4 de `10-plan-por-etapas.md` (4.1 a 4.10), **suma la tarea 5.1 (ventas, líneas y descuentos)**, que se adelanta de la etapa 5 (punto 2 de la sección 2.3), y construye lo que las etapas 2 y 3 dejaron para esta: la clave foránea de `consent_signatures.booking_id`, "Mis reservas" del portal, la pausa rápida de la venta web, los descuentos inmediatos y el recálculo al reprogramar con `quoteCart`. Sigue el formato de `etapa-3-catalogo-precios-y-promociones.md`.
>
> Lo que viene de decisiones del usuario está en `09` (secciones 1, 2.8, 6, 7.b y 8.1), `00`, `14` y `15`, y acá solo se referencia. Las nueve decisiones nuevas de esta etapa están en la sección 2.3 (**decididas por el usuario el 2026-12-05**; la novena, distinta de la propuesta: el dinero se registra como en un sistema contable). Lo que este plan define por primera vez está en la sección 2.2 (**propuestas de Claude, aprobadas por el usuario el 2026-12-05**), y los puntos que tocan un documento, en la sección 2.4 (**aprobados**). Lo confirmado está en la sección 8.

## 1. Reglas para quien ejecuta

Valen las de `etapa-0-base.md`, sección 1 (leer antes de empezar, un paso por ejecución, no decidir nada por cuenta propia, pruebas en la misma ejecución, cambios de base solo por migración, código en inglés e interfaz en español rioplatense, sin secretos, nada propio de un cliente, un solo componente para cada cosa, resumen al cerrar cada paso). Además:

1. **Leer antes de empezar:** `CLAUDE.md`, este documento completo, `09` secciones 1, 2, 5.2, 6, 7.b y 8.1, `14` secciones 2.1, 3, 4, 5 y 9, `15` secciones 6 a 9, `02` sección 5.d, `17` secciones 2 y 3, `etapa-0-base.md` sección 5 (convenciones de base, acciones y pantallas) y `etapa-3-catalogo-precios-y-promociones.md` secciones 4.2 a 4.4 (precio, promociones y combos).
2. **Lo que ya existe y se reutiliza** (no se vuelve a construir): `defineAction` (acceso `public`, `staff`, `session` o `customer`; transacción, idempotencia, límite de pedidos, módulo propio de la acción, PIN en el momento con `approval` `always` o `if-lacking`, `invalidatesWebContent`), `withTransaction` (reintenta sola ante un bloqueo cruzado, errores 1213 y 1205), `authorize`, `audit_log`, la cola de tareas y el worker (tareas programadas en `src/core/jobs/worker.ts`), los lookups (`defineLookup`), el dinero (`src/core/money.ts`, `formatMoney`), las fechas (`src/core/dates.ts`: `businessDate`, `localTime`, `fromLocalInput`, `ageOn`), `businessTimeZone`, los horarios (`src/core/hours/rules.ts`: `resolveOpeningHours`, `weekdayOf`, `minutesOf`), la ventana de uso (`src/core/pricing/window.ts`: `matchesWindow`, `describeWindow`), **`quoteCart`** (`src/modules/catalog/pricing.ts`, la única forma de calcular un precio para cobrar), la cobertura de consentimientos (`src/core/consents/coverage.ts`), la búsqueda y el alta rápida de clientes y la sección Familia (etapa 2, C1 y C5), el ingreso de clientes (`getCustomerSession`), la protección contra robots (`getCaptcha`), el email preparado (`sendEmail`, plantillas de `src/core/email/templates.ts`, proveedor `none`), la fusión de fichas (`src/core/customers/merge.ts`, listas `CUSTOMER_REFERENCES` y `PARTICIPANT_REFERENCES`), `NO_DELETE_TABLES` (`src/core/instance/setup.ts`), las preguntas frecuentes nuestras (`src/content/faq/index.ts`), `ApprovalDialog` (`src/modules/staff-auth/components/approval-dialog.tsx`) y los componentes de `src/ui` (`SearchBar`, `ListFilters`, `CardList`, `LookupSelect`, `Select`, `TextField`, `MoneyField`, `DateField`, `SwitchField`, `CheckboxField`, `Dialog`, `BottomSheet`, `ConfirmDialog`, `Tabs`, `StatusBadge`, `EmptyState`, `PageHeader`, `FoldSection`, `ReorderButtons`, `WeekdayPicker`, `TimeRangeField`, `PinPad`, `QrCode`, `Pagination`).
3. **Si falta un componente de `src/ui`, se mejora o se crea ahí**; una pantalla nunca arma el suyo. Esta etapa crea los de la sección 4.7.
4. **Mobile first sin excepciones:** cada pantalla se construye para 360 px y se prueba así antes de mirar tablet y escritorio. **Recepción usa tablet:** las pantallas del personal se prueban también a 768 px.
5. **Precios en el servidor:** todo precio y todo descuento sale de `quoteCart` y de los descuentos manuales de la sección 4.5, calculados en el servidor. El navegador solo muestra lo que devuelve el servidor (`14`, sección 5). La prueba estructural de la etapa 3 sigue valiendo.
6. **El aforo se toca en un solo lugar:** solo `src/core/bookings/capacity.ts` escribe `time_slots.occupied` y `booking_slot_allocations` (sección 4.3). Una prueba estructural lo verifica.
7. **Datos de ejemplo:** las pruebas usan zonas, productos, clientes y chicos inventados (fábricas de `tests/helpers/factories.ts`). Ningún dato real del cliente.

## 2. Decisiones de este plan

### 2.1. Ya decididas por el usuario (fuentes)

| # | Decisión | Dónde |
|---|---|---|
| U1 | **Franjas de una hora, en punto:** 50 minutos de salto y 10 de recambio, con el recambio configurable (5, 10, 15…). Packs de 2 o 3 horas ocupan franjas seguidas. No hay productos de media hora | `00`, sección 3; `09`, 6.2 |
| U2 | **Franjas materializadas**, bloqueo de filas (`SELECT … FOR UPDATE`) siempre en el mismo orden y reintento ante un bloqueo cruzado; una retención vencida deja de contar al consultar | `09`, 6.2 |
| U3 | **El salto arranca en punto** aunque la familia llegue tarde; hay que estar **15 minutos antes** (configurable por producto) | `00`, sección 3; `09`, 6.2 |
| U4 | **Reserva web sin pagar retenida 15 minutos** (configurable), con límites contra el abuso (por IP y por cliente, tope de personas, captcha) | `09`, 6.3; `14`, 9 |
| U5 | **Reservar sin nombrar a cada participante** hasta el check-in, y el **saltador sin datos** como atajo | `09`, 6.3 |
| U6 | **Los datos se cargan una sola vez:** el cliente que vuelve se busca y se autocompleta con sus chicos | `00`, sección 5 |
| U7 | **Tablero visual de franjas y aforo** (día, semana, ahora), con colores con significado; es la primera pantalla en vivo y trae la pieza única de consulta periódica y el aviso "sin conexión" | `09`, 6.2.b; `02`, 5.d |
| U8 | **Nada queda a medias:** la reserva crea reserva, ítems, ocupación, participantes, venta y líneas en una sola transacción; los servicios externos van afuera | `09`, 2.8 |
| U9 | **Las promos se evalúan contra el inicio de cada ítem**, no contra la hora de compra; el precio sale de `quoteCart` | `09`, 6.4; etapa 3, CA6 |
| U10 | **Descuentos inmediatos** con el precio de lista a la vista, motivo, quién autorizó y **topes por rol** (un permiso con valor); por encima del tope, autorización en el momento con PIN | `07`, nota 8; `15`, 6 y 7 |
| U11 | **Medias:** se venden por la web por cantidad, sin stock, y el talle se marca al entregar | `09`, 7.b |
| U12 | **Pausa rápida del encargado** para la venta web de un producto o un talle, con permiso propio y PIN, junto con la reserva web | `10`, etapa 4 (heredado de la etapa 3) |
| U13 | **La migración que crea `bookings` agrega la clave foránea de `consent_signatures.booking_id`** | `10`, etapa 4 (heredado de la etapa 2) |
| U14 | **Email preparado sin servicio:** nada puede depender de que un email llegue | `CLAUDE.md` |

### 2.2. Propuestas de Claude, aprobadas por el usuario (2026-12-05)

Aprobadas todas como se proponían; A7, A8 y A10 ya con la forma del punto 9 de 2.3. Temas: aforo y franjas (A1 a A6), venta y pago (A7 a A10), reservas (A11 a A16), web (A17 a A20), permisos, menú y configuración (A21 a A23) y avisos (A24).

| # | Propuesta | Por qué |
|---|---|---|
| A1 | **Zonas** por sede, con nombre, **capacidad** (personas a la vez), **recambio** por defecto (10 min) y color para el tablero. Cada producto de salto ocupa **una sola zona**. Sin tope total del local (punto 1 de 2.3). Las **edades** van en el salto, no en la zona (`09`, 6.1 las tenía en los dos): "Kids Zone de 2 a 6" es la configuración de sus saltos | Cubre cualquier respuesta del cliente a `18`, 2.1 sin cambiar tablas |
| A2 | **Plantillas = reglas de aforo**, como las reglas de precio: una lista ordenada por zona, cada una con su ventana (días, horas, feriado y fechas, con `matchesWindow`) y una capacidad y/o un recambio; **gana la primera que coincide** y, si ninguna, valen los de la zona. Ejemplo: "Vacaciones de invierno, 100 lugares" arriba de "Sábados de 15 a 19, 80 lugares" | Mismo mecanismo que el cliente ya aprendió en los precios ("de arriba hacia abajo, gana la primera") |
| A3 | **Las horas de las franjas salen del horario de apertura** (`business_hours` más `calendar_exceptions`): una franja por zona y por hora en punto, desde la primera hora en punto que no es anterior a la apertura hasta la última que **termina** antes o justo al cierre. Con dos tramos en un día, franjas en los dos | El cliente ya carga horarios y feriados; no se cargan horas dos veces |
| A4 | **Horizonte de 90 días** (`18`, 2.13, configurable); una tarea diaria completa el horizonte y cada cambio de horarios, excepciones, feriados, zonas o plantillas encola la regeneración de su sede. Las franjas pasadas no se tocan nunca | `09`, 6.2 |
| A5 | **Regenerar no rompe reservas:** una franja sin reservas que queda fuera de horario se borra; una con reservas queda marcada **"fuera de horario"**, no se vende y aparece en "Cerrar un día con reservas" (RS12). Si una plantilla baja la capacidad por debajo de lo ocupado, esa franja conserva su capacidad y se avisa | `09`, 6.2 ("bajar la capacidad no toca franjas con reservas") |
| A6 | **Bloqueos** por sede, zona (o todas), fechas y horas, que **restan lugares** o **cierran** (sin cantidad), con motivo. Se reflejan en `time_slots.blocked_seats` en la misma transacción | El tablero muestra el lugar libre real sin recalcular |
| A7 | **Ventas mínimas de la etapa 4** (tarea 5.1 adelantada, punto 2 de 2.3), **como un libro contable** (punto 9 de 2.3, detalle en 4.4): `sales` (ventas y **notas de crédito internas**), `sale_items`, `sale_discounts` y `number_sequences`, que **solo se agregan**. La venta se crea con las **fotos del momento** (`09`, 2.3): en recepción, al confirmar; en la web, **al aprobarse el pago** (una retención no es una venta). Los componentes de un combo son líneas hijas con total cero. Sin pantallas de ventas propias: los documentos se ven dentro de la reserva | `09`, 2.1, 2.3 y 2.8; una retención abandonada no deja movimientos de dinero |
| A8 | **Pago web con un proveedor simulado detrás de una interfaz** (`PaymentProvider`): `none` (la reserva online no se ofrece) y `fake` (solo en los ambientes `local` y `test`). Dos tablas: **`payment_intents`** (el intento de pago, que cambia de estado: pendiente, aprobado, rechazado, vencido) y **`payments`** (el cobro, que **solo se agrega** cuando el intento se aprueba). La etapa 5 suma Mercado Pago, avisos, devoluciones, contracargos y conciliación sobre el mismo punto de entrada (`handlePaymentUpdate`) | Permite probar la reserva web de punta a punta sin Mercado Pago (punto 2 de 2.3); el intento no es un movimiento de dinero, el cobro sí |
| A9 | **Reserva de recepción: "se cobra en el local".** Queda **confirmada** (el lugar está asegurado) con su venta; el cobro presencial llega con el bloque B. El tablero muestra "A cobrar $X" | El bloque B todavía no existe y la gente que llega sin reserva no puede esperar |
| A10 | **Pago tardío** (`14`, 5): si el pago llega después de vencida la retención y las franjas siguen libres, se confirma; si no, se registran el cobro y la venta, y la venta se anula con una nota de crédito ("Sin lugar al llegar el pago"): la reserva queda vencida con **saldo a devolver**. La devolución real la hace la etapa 5 | El dinero entró y tiene que quedar registrado; la corrección es un documento opuesto |
| A11 | **Una hora de inicio por reserva.** Todas las líneas que ocupan aforo de una reserva arrancan a la misma hora (pueden ser de zonas y duraciones distintas). Otra hora es otra reserva | Simplifica la elección en la web y en recepción |
| A12 | **Qué se reserva:** productos de salto (`timed_service` con su configuración), **combos con un solo salto adentro** (punto 5 de 2.3) y adicionales (`resale`, como las medias). Un salto sin configurar no se vende ("Falta configurar el salto de «…»"); los **paquetes de evento** esperan al bloque E | Puntos 2 y 5 de 2.3; punto 2 de la etapa 3 |
| A13 | **Estados de esta etapa:** `pending_payment` (web, con vencimiento), `confirmed`, `cancelled` y `expired`. `checked_in`, `completed` y `no_show` los pone el bloque A. **`confirmed` quiere decir "lugar asegurado"**; si está pagada lo dice la venta | Ver 2.4, punto 2 |
| A14 | **Participantes:** se pueden nombrar (de la familia del responsable) o no; los no nombrados se ven como "1 sin nombre". Las filas de saltadores anónimos y el check-in los suma el bloque A. Edad: si el chico tiene fecha de nacimiento y el salto tiene edades, la web lo frena y recepción avisa y deja seguir | U5; en recepción manda quien está mirando al chico |
| A15 | **Código de reserva** de 8 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (sin 0, O, 1, I, L), único, al azar; el QR lleva solo el código (`14`, 3) | `09`, 1 |
| A16 | **Tope "casi lleno":** una franja está casi llena cuando queda libre el 25 % o menos de su capacidad efectiva. Colores: libre (verde), casi lleno (naranja), completo (rojo), bloqueado (gris), fuera de horario (gris rayado) | `09`, 6.2.b; constante en el código |
| A17 | **Reserva web en una sola dirección** (`/reservar`), en pasos: qué y cuántos → qué día (calendario con colores) → a qué hora (con el **total de cada hora**, porque el precio cambia por regla y por promo) → medias → entrar (si no entró) → quiénes saltan (opcional) → resumen y "Reservar y pagar". Se ve la disponibilidad sin entrar; para reservar hay que entrar (punto 3 de 2.3) | Pocas cosas por pantalla; la hora más barata se ve sin buscarla |
| A18 | **Límites contra el abuso** (`14`, 9): captcha al retener; hasta **2 retenciones activas por cliente**; 5 intentos de retener por cliente y 10 por IP por hora; hasta **20 personas** por reserva web (configurable; más, por WhatsApp o en el local); disponibilidad y precios públicos con límite de 120 y 60 pedidos por minuto por IP | Sin esto un robot bloquea un sábado entero |
| A19 | **Disponibilidad pública:** solo colores y "Quedan N lugares" cuando quedan 10 o menos; nunca reservas, nombres ni capacidad | `14`, 1 (mínimo dato) |
| A20 | **El botón "Reservar" de la web** usa `business.web.bookingUrl` si está cargado; si está vacío y la reserva online está disponible (módulo `bookings` prendido y proveedor de pago distinto de `none`), lleva a `/reservar` | No cambia lo que ya configuró el cliente |
| A21 | **Permisos nuevos** (detalle en 3.1): `bookings.view`, `bookings.create`, `bookings.cancel`, `bookings.discount` (con tope), `bookings.capacity` y `bookings.setup` (módulo `bookings`) y `catalog.web_pause` | Lista de `15`, sección 7 (reservas: ver · crear y modificar · cancelar y reprogramar · bloquear franjas y cambiar aforo; descuentos con tope) |
| A22 | **Configuración nueva `business.bookings`** (sección 4.8), editable en Configuración con `settings.manage` | Lo que `18` deja como configuración |
| A23 | **Menú:** "Reservas" pasa a ser la **primera entrada** y entra en la barra de abajo del celular para quien tiene `bookings.view` | Es la pantalla que recepción usa todo el día |
| A24 | **Avisos sin email:** se arman y se registran (confirmación, recordatorio 24 h antes, reprogramación y cancelación, todos con "llegá N minutos antes" y el consentimiento pendiente), pero sin proveedor no salen. Mientras tanto, la confirmación y el QR están en la pantalla final y en "Mis reservas", y la reserva del sistema interno tiene **"Avisar por WhatsApp"** (abre WhatsApp con el texto armado, sin API) | U14; el recordatorio de vencimiento del consentimiento venía de la etapa 2 |

### 2.3. Nueve puntos decididos por el usuario (2026-12-05)

Se preguntaron uno por uno; los ocho primeros, como se proponían; el noveno, **distinto de la propuesta**.

1. **Aforo con diseño genérico** (`18`, 2.1 deja de frenar): zonas con capacidad propia que carga el admin; cada salto ocupa una sola zona; **sin tope total del local**; el acompañante de Kids Zone es un producto que ocupa o no ocupa lugar, según cómo lo cargue el admin (un producto de salto con su zona, o un adicional sin aforo).
2. **Se adelanta la tarea 5.1 a la etapa 4** (ventas, líneas, descuentos, fecha de negocio y numeración): la reserva crea su venta en la misma transacción, como pide `09`, 2.8. El pago web usa un **proveedor simulado detrás de una interfaz** hasta que la etapa 5 conecte Mercado Pago; la reserva de recepción queda **"se cobra en el local"**. El total de horas no cambia: una L pasa de la etapa 5 a la 4.
3. **La reserva web exige entrar con una cuenta** (Google o usuario con email; en producción, sin servicio de email, solo Google). Se ve la disponibilidad sin entrar.
4. **El cliente reprograma desde "Mis reservas"** hasta 24 h antes si el precio nuevo es **igual o menor** (sin devolver la diferencia); si sube, lo hace recepción, que deja la diferencia como saldo a cobrar en el local. La etapa 5 suma pagar la diferencia por la web.
5. **Combos con un salto adentro:** la reserva los vende y ocupan aforo según ese salto; como máximo un salto por combo.
6. **Reserva sin responsable ("Sin datos")** en recepción, como atajo secundario; el camino principal es buscar y autocompletar. El consentimiento de esos saltadores se toma en el ingreso (bloque A). En la web siempre hay responsable.
7. **Topes de descuento por defecto:** recepción **10 %**, encargado **30 %**, admin **100 %**; por ítem y por reserva, con motivo obligatorio. Se editan por rol y por persona.
8. **Venta de la franja en curso:** recepción hasta **20 minutos** después de empezar; la web, solo franjas que no empezaron. Configurable.
9. **El dinero se registra como en un sistema contable.** La propuesta era que ventas y pagos se pudieran modificar sin borrarse. **Decidido distinto:** un movimiento de dinero **nunca se borra ni se modifica**; uno equivocado se corrige con **otro igual y opuesto**. Si una venta se cancela, se genera una **nota de crédito**; la venta no se toca. Cómo se baja a esta etapa (propuesta de Claude sobre esa regla, aprobada junto con el plan): sección 4.4.

### 2.4. Puntos que tocan un documento (aprobados por el usuario el 2026-12-05)

1. **Libro de ventas que solo se agrega** (punto 9 de 2.3). `sales`, `sale_items`, `sale_discounts` y `payments` van a `APPEND_ONLY_TABLES`: el usuario de base de la app solo puede leer y agregar (como pide `14`, sección 8, que no cambia). Lo que sí cambia de estado se separa del dinero: la reserva, sus ítems y el intento de pago (`NO_DELETE_TABLES`). El estado de una venta (a cobrar, pagada, a devolver) **no se guarda: se calcula** con sus documentos y sus cobros. Se corrigen `09`, 2.6 (una línea no se anula: se acredita) y 7.b (la entrega de las medias va en un registro propio del bloque A, no en la línea de venta).
2. **Qué quiere decir `confirmed`.** `09`, 6.3, dice "pagada total o parcialmente según la regla de seña". Con la reserva de recepción que se cobra en el local (A9): `confirmed` = lugar asegurado, y el pago se lee en el saldo de la reserva. Se corrige `09`, 6.3.
3. **Un poco de la tarea 5.2 entra acá** (A8): `payment_intents`, `payments`, la interfaz `PaymentProvider` con los proveedores `none` y `fake`, y `handlePaymentUpdate`. Mercado Pago, los avisos, la seña, las devoluciones, los contracargos y la conciliación siguen en la etapa 5. Entra en el margen, sin cambiar la estimación.
4. **Valores iniciales de `18`** que esta etapa adopta: 2.4 (punto 8 de 2.3), 2.5 (reprogramar hasta 24 h antes, sin devolución automática; el cliente **no cancela** desde el portal: ve "Para cancelar, escribinos" con el WhatsApp del negocio), 2.6 (punto 4 de 2.3), 2.9 (por ítem y por reserva, punto 7) y 2.13 (90 días). Se anotan en `18`.

### 2.5. Cuentas y accesos que tiene que crear el usuario

Ninguna. Las credenciales de Mercado Pago son de la etapa 5.

### 2.6. Respuestas del cliente que la frenan

Ninguna. `18`, 2.1 (zonas y aforo) se resuelve con el diseño genérico (punto 1 de 2.3); el resto es configuración con valor inicial (2.4).

## 3. Orden de ejecución

Cada fila es **una rama y un commit** (`/feature-start`, `/feature-finish`). Primero lo que define el aforo (zonas y franjas), después la venta (que la reserva necesita), el motor, y recién ahí las pantallas: primero el tablero (donde vive recepción), la carga rápida y los descuentos, después la web y el portal, y al final lo que cambia reservas hechas.

| Paso | Tarea | Qué | Tamaño |
|---|---|---|---|
| RS1 | 4.1 | Zonas, reglas de aforo (plantillas) y configuración de salto en el producto; lookup `zones` | M |
| RS2 | 4.2 | Generación de franjas, regeneración al cambiar horarios y bloqueos | M |
| RS3 | 5.1 (adelantada) | Ventas: `sales`, líneas, descuentos, numeración y fecha de negocio | L |
| RS4 | 4.3 | Motor de disponibilidad y de reserva con concurrencia, retenciones y vencimiento; `bookings` y la clave foránea de las firmas | XL |
| RS5 | 4.8 | Pieza única en vivo y tablero de franjas y aforo (día, semana, ahora) | L |
| RS6 | 4.5 | Carga rápida en recepción y detalle de la reserva | L |
| RS7 | 4.6 | Descuentos inmediatos con topes por rol y PIN | M |
| RS8 | 4.4 (parte 1) | Reserva web: pasos, retención, límites, pago simulado y `payments` | XL (con RS9) |
| RS9 | 4.4 (parte 2) | "Mis reservas" en el portal y pausa rápida de la venta web | — |
| RS10 | 4.7 | Cancelación, reprogramación (staff y portal) y vencimientos | M |
| RS11 | 4.9 | Avisos: confirmación, recordatorio, llegada, cambios; "Avisar por WhatsApp" | M |
| RS12 | 4.10 | Cerrar un día con reservas: reprogramar o cancelar en bloque | M |
| RS13 | Cierre | Revisión de seguridad, recorrido en celular y tablet, registro y documentos | — |

### 3.1. Permisos nuevos (se suman al catálogo en el paso que los usa)

| Permiso | Grupo | Módulo | Con PIN | Roles por defecto | Paso |
|---|---|---|---|---|---|
| `bookings.setup` (zonas y reglas de aforo) | Reservas | `bookings` | No | admin | RS1 |
| `bookings.capacity` (bloquear franjas, cerrar un día con reservas) | Reservas | `bookings` | Sí | admin, manager | RS2 |
| `bookings.view` (tablero, buscar y ver reservas) | Reservas | `bookings` | Sí | admin, manager, reception | RS5 |
| `bookings.create` (crear y modificar: participantes, notas) | Reservas | `bookings` | Sí | admin, manager, reception | RS6 |
| `bookings.discount` (**con tope**, en porcentaje) | Reservas | `bookings` | Sí | admin 100, manager 30, reception 10 | RS7 |
| `catalog.web_pause` (pausar la venta web de un producto o un talle; **siempre pide el PIN**) | Catálogo | — | Sí | admin, manager | RS9 |
| `bookings.cancel` (cancelar y reprogramar) | Reservas | `bookings` | Sí | admin, manager, reception | RS10 |

- Se asignan por defecto al desplegar (`permission_defaults_applied`). **`bookings.discount` es el primer permiso con valor:** el catálogo suma `defaultValues` (valor por rol) y el mecanismo de asignación por defecto lo guarda en `role_permissions.value` (RS7).
- **Al sumarlos, actualizar las listas de permisos por defecto escritas a mano en `tests/integration/staff.test.ts`** (corrección después del cierre de la etapa 2).

### 3.2. Menú del sistema interno

| Entrada | Dirección | Grupo | Permiso | Módulo | Paso |
|---|---|---|---|---|---|
| Zonas y aforo | `/admin/reservas/zonas` | Reservas | `bookings.setup` | `bookings` | RS1 |
| Bloqueos | `/admin/reservas/bloqueos` | Reservas | `bookings.capacity` | `bookings` | RS2 |
| Reservas | `/admin/reservas` | Reservas | `bookings.view` | `bookings` | RS5 |
| Venta web | `/admin/catalogo/venta-web` | Catálogo | `catalog.web_pause` | — | RS9 |

"Reservas" va **primera** en el menú y en la barra de abajo del celular (A23); las pruebas de la etapa 0 que fijan el orden del menú se actualizan a propósito en RS5. "Nueva reserva" (`/admin/reservas/nueva`) y el detalle (`/admin/reservas/[code]`) no son entradas del menú: se llega desde el tablero. "Cerrar un día con reservas" (`/admin/reservas/cierre`) se abre desde el tablero y desde los horarios (RS12). La categoría de ayuda nueva es **Reservas**.

## 4. Convenciones de esta etapa

### 4.1. Esquema físico

Todas las tablas llevan `id CHAR(26)` (ULID) y las cuatro columnas de auditoría (`auditColumns()`); las que se archivan, `archived_at`. Única excepción: `number_sequences`, tabla técnica (solo `id`, `scope`, `last_number` y `updated_at`). Tipos y estados en `VARCHAR(30)` validados con Zod. Montos `DECIMAL(12,2)` como texto con `src/core/money.ts`. Instantes en `DATETIME(3)` en UTC; fechas de negocio en `DATE`. Claves foráneas declaradas, con índice y sin borrado en cascada; si un nombre automático supera los 64 caracteres, nombre propio (lo controla la prueba estructural de la etapa 2). Las tablas van en `src/core/db/schema/bookings.ts` y `src/core/db/schema/sales.ts`. Cada paso genera **su propia migración** (la siguiente libre de `drizzle/`, hoy `0033`) con `npm run db:generate`. Días, horas y feriados de las reglas de aforo y de los bloqueos, como en la etapa 3, sección 4.1 (`weekdays VARCHAR(7)`, `TIME` con [desde, hasta), `DATE` inclusivas).

**Dinero que solo se agrega** (punto 9 de 2.3 y punto 1 de 2.4): `sales`, `sale_items`, `sale_discounts` y `payments` se suman a **`APPEND_ONLY_TABLES`** en el paso que las crea (el usuario de base de la app: `SELECT, INSERT`). Ninguna acción hace `UPDATE` ni `DELETE` sobre ellas: una prueba estructural lo verifica en el código y otra, contra la base, que el usuario de la app no puede. **Lo que cambia de estado sin ser dinero** (`bookings`, `booking_items` y `payment_intents`) va a `NO_DELETE_TABLES`. Las dos listas se anotan en `docs/operacion/alta-de-instancia.md`. `time_slots`, `slot_blocks`, `slot_templates`, `zones`, `jump_products`, `booking_slot_allocations` y `booking_participants` sí se borran (no son dinero ni evidencia; el bloque A decide qué pasa con los participantes cuando hay check-in).

**Fusión de fichas:** RS3 suma `sales.customer_id` a `MERGE_EXEMPT_REFERENCES` (las ventas no se modifican; nota de RS3); RS4 suma `bookings.customer_id` y `booking_participants.participant_id` (`PARTICIPANT_REFERENCES`). Si los dos chicos que se fusionan están en la misma reserva, la fila del descartado se borra antes de mover (una prueba lo cubre). La prueba estructural de la etapa 2 lo exige.

### 4.2. Franjas (`src/core/bookings/slots.ts`, funciones puras)

`planSlots({ date, zones, templates, openingRanges, holidays, timeZone })` devuelve las franjas de un día de una sede:

1. Para cada tramo de apertura del día (`resolveOpeningHours`: semana habitual, excepción `closed` o `special_hours`), las horas en punto `H` con `H ≥ apertura` y `H + 60 min ≤ cierre`. Un día sin tramos no tiene franjas.
2. Para cada zona activa y no archivada de la sede y cada hora: la **primera regla de aforo** de la zona, en el orden de la lista y no archivada, cuya ventana coincide con el inicio (`matchesWindow`: fechas, días, feriado y hora en [desde, hasta)). Capacidad = la de la regla o, si no tiene, la de la zona; recambio = el de la regla o, si no tiene, el de la zona.
3. Cada franja: `starts_at` (UTC), `ends_at = starts_at + 60 min`, `business_date`, `capacity`, `turnover_minutes`. El salto termina en `starts_at + 60 − recambio` ("de 15:00 a 15:50").

**Ejemplos** (zona "Área principal", capacidad 60, recambio 10; reglas: 1 "Vacaciones de invierno" del 13/07 al 24/07, 100 lugares; 2 "Sábados de 15 a 19" `6`, 15:00–19:00, 80 lugares, recambio 15):

| Caso | Horario del día | Franjas |
|---|---|---|
| Sábado común | 10:00–20:00 | 10 a 19 (diez franjas); de 15 a 18 con 80 lugares y recambio 15, el resto con 60 |
| Sábado en vacaciones | 10:00–20:00 | Diez franjas con 100 lugares (la regla 1 está arriba) |
| Lunes cerrado | — | Ninguna |
| Lunes feriado con excepción 14:30–19:00 | 14:30–19:00 | 15, 16, 17 y 18 (la de 14 no: empieza antes de abrir) |
| Viernes 10:00–13:00 y 16:00–21:30 | Dos tramos | 10, 11, 12, 16, 17, 18, 19 y 20 (la de 21 terminaría 22:00) |

`syncSlots(tx, { locationId, from, to })` compara lo planeado con lo que hay (sección 2.2, A4 y A5): crea las que faltan; actualiza capacidad y recambio de las que no tienen reservas; en las que tienen reservas, sube la capacidad o la deja si la nueva es menor que lo ocupado (y lo informa); borra las sobrantes sin reservas y marca `outside_hours` las sobrantes con reservas. Devuelve un informe (creadas, actualizadas, borradas, fuera de horario, sin poder bajar). Nunca toca franjas que ya empezaron.

### 4.3. Disponibilidad y concurrencia (`src/core/bookings/availability.ts` puro y `src/core/bookings/capacity.ts`)

- **Lugar libre de una franja** = `capacity − blocked_seats − occupied + retenidas_vencidas`, donde `retenidas_vencidas` es lo que ocupan las reservas `pending_payment` con `held_until` pasado (U2). Nunca menor que cero.
- **Una línea** de salto con `slot_count = N` que empieza a la hora `H` necesita las `N` franjas seguidas de su zona desde `H`, del mismo día de negocio, que existan, no estén `outside_hours` y tengan lugar libre ≥ sus personas. Personas = cantidad × `persons_per_unit` (en un combo: cantidad del combo × cantidad de la opción de salto × `persons_per_unit`).
- **Vendible** según el canal (punto 8 de 2.3): web, `starts_at > ahora`; recepción, `starts_at + receptionCurrentSlotMinutes > ahora`. Y dentro del horizonte.
- **Reservar** (`reserveSlots(tx, needs)`): (1) `SELECT … FOR UPDATE` de **todas** las franjas que necesita la reserva, **ordenadas por `starts_at`, `zone_id` e `id`**; (2) libera, dentro de la misma transacción, las reservas retenidas vencidas que ocupan esas franjas (pasan a `expired` y su intento de pago a `expired`; no tienen venta); (3) verifica el lugar libre de cada franja; si falta, error claro ("Ya no quedan lugares a las 15:00 en Área principal: quedan 3"); (4) suma `occupied` e inserta `booking_slot_allocations`. Liberar (`releaseSlots`) bloquea en el mismo orden, resta y borra las asignaciones.
- **Retención:** una reserva web nace `pending_payment` con `held_until = ahora + holdMinutes` y **ocupa** sus franjas. La tarea `bookings.expire_holds` (cada minuto) vence las pasadas; la consulta y el paso (2) no la esperan.
- **Control:** la tarea diaria `bookings.check_occupancy` compara `occupied` con la suma de asignaciones de las reservas no vencidas ni canceladas; si difieren, registra el error en el registro de errores y en `audit_log` y corrige el contador.
- **Ejemplo de concurrencia:** franja de las 15 con 1 lugar libre y dos reservas de 1 persona a la vez: la primera bloquea la fila y reserva; la segunda espera el bloqueo, ve 0 libres y recibe el error. Nunca quedan 61 personas en 60 lugares.

### 4.4. Ventas como libro contable (`src/core/sales/`)

**La regla** (punto 9 de 2.3): una venta, sus líneas, sus descuentos y un cobro **nunca se modifican ni se borran**. Lo equivocado o lo que cambió se corrige con un **documento opuesto**: una **nota de crédito interna** (`sales.kind = credit`) que apunta a la venta que corrige. La nota de crédito fiscal ante ARCA la emite el bloque C cuando la venta tenía comprobante fiscal; la de esta etapa es el registro comercial (`09`, 2.1: la venta es comercial y el comprobante, fiscal).

- **Cuándo nace una venta:** en recepción, en la transacción que confirma la reserva; en la web, en la transacción que registra el pago aprobado (`handlePaymentUpdate`). Mientras la reserva web está retenida, el precio vive en la **foto del cálculo** de la reserva (`bookings.quote_snapshot`, JSON validado con Zod) y en el intento de pago; si vence, no queda ningún movimiento de dinero.
- `saleLinesFromQuote(quote, catalog)` (pura): por cada línea del cálculo, una `sale_item` con la **foto del momento** (nombre del producto y de la variante, unidad de negocio, IVA, precio de lista por unidad, de dónde salió el precio y el nombre de la regla, cantidad, descuentos, total, `use_at`); los componentes del combo como líneas hijas (`parent_item_id`) con precio y total cero; cada promoción aplicada y cada descuento manual como una fila de `sale_discounts`.
- `creditSale(tx, { saleId, reason })`: nota de crédito **total** de una venta: un documento `credit` con `credits_sale_id`, el motivo y una línea por cada línea de la venta (`credits_item_id`), con la **misma cantidad** y los **importes en negativo**, y sus descuentos espejados en negativo. Una venta se acredita una sola vez (falla si ya tiene nota de crédito); en esta etapa no hay notas de crédito parciales.
- `rebillBooking(tx, booking, newQuote)`: el único camino para cambiar lo que cobra una reserva (reprogramar, sumar un descuento después): acredita la venta vigente y crea una venta nueva con el cálculo nuevo. Así queda a la vista qué se vendió primero y qué después.
- `nextNumber(tx, scope)`: bloquea la fila de `number_sequences` (`FOR UPDATE`) y devuelve el siguiente; correlativo y sin huecos (si la transacción se corta, el número no se usa). Dos numeraciones: `sale` (ventas) y `credit` (notas de crédito), como en un sistema contable.
- `business_date` de cada documento = fecha de negocio del momento en que se crea.
- **Saldo de una reserva** (`bookingBalance`, puro, **no se guarda**): suma de los totales de sus documentos (las notas de crédito restan) menos la suma de sus cobros. Mayor que cero: **"A cobrar $X"**; cero con cobros: **"Pagada"**; menor que cero: **"A devolver $X"**; cero sin cobros: **"Sin cargo"**. El saldo de una venta se calcula igual. `open` y las cuentas de mesa son de la entrega 2.
- Totales de un documento: `list_total`, `discount_total` y `total` = suma de sus líneas de primer nivel, fijados al crearlo.

**Ejemplos:**
- Reserva de recepción de $20.000 que se cancela sin pagar: venta 101 por $20.000 y nota de crédito 7 por −$20.000; saldo $0, "Sin cargo".
- La misma reserva, pagada en la web y cancelada: cobro $20.000, venta $20.000, nota de crédito −$20.000; saldo −$20.000, "A devolver $20.000" (la devolución, etapa 5, es otro movimiento opuesto: un cobro negativo).
- Reprogramada sin pagar de las 15 (2x1, $10.000) a las 17 (sin promo, $20.000): venta 101 $10.000, nota de crédito −$10.000, venta 102 $20.000; saldo "A cobrar $20.000".
- Pagada a $10.000 y reprogramada por recepción a un horario de $20.000 (punto 4 de 2.3): nota de crédito de la 101 y venta 102 por $20.000; saldo "A cobrar $10.000" en el local.

### 4.5. Descuentos manuales (`src/core/sales/discounts.ts`, función pura)

`applyManualDiscounts({ lines, discounts })`, después de las promociones:

- Un descuento es **por ítem** (una línea) o **por reserva** (todas las líneas de primer nivel), en **porcentaje** (0,01 a 100) o **monto** (0,01 hasta lo que queda), con **motivo** (1 a 200 caracteres).
- Base = lo que queda de la línea (o de la reserva) después de las promociones. Monto = porcentaje × base, redondeado a dos decimales; con monto, se toma tal cual.
- **Por reserva**, se reparte entre las líneas en proporción a lo que queda de cada una, redondeando cada parte a dos decimales y dejando la diferencia de redondeo en la última línea; las filas comparten `discount_group`. Así devolver una línea (etapa 5) devuelve exactamente su parte.
- **Porcentaje efectivo** = monto / base × 100. Si supera el tope del operador (`bookings.discount`, el mayor entre rol y extras), hace falta la autorización en el momento de alguien cuyo tope lo cubra.
- Ningún total queda negativo. Un descuento por reserva y uno por ítem se pueden sumar; dos por reserva, no (se reemplaza).
- Un descuento que se hace **después** de crear la venta (sin cobros o, **decidido por el usuario el 2026-12-08**, con cobros y solo hasta lo que falta cobrar) pasa por `rebillBooking` (4.4): nota de crédito de la venta y venta nueva con el descuento.

**Ejemplos:** 3 entradas de $10.000 con un 3x2 ya aplicado (queda $20.000): 10 % por reserva = $2.000, $1.000 en cada una de las dos que se pagan; total $18.000. Recepción (tope 10 %) carga 15 %: pide el PIN de un encargado (tope 30 %). Un monto de $5.000 sobre una entrada de $10.000 es 50 %: solo el admin.

### 4.6. Pago (`src/core/providers/payments/`, `src/core/bookings/payment.ts`)

- `PaymentProvider`: `createCheckout({ reference, amount, description, expiresAt, returnUrl })` → `{ checkoutUrl, providerPaymentId? }` y `getPayment(reference)` → `{ status: "pending" | "approved" | "rejected" | "cancelled", providerPaymentId, amount, approvedAt }`.
- Variable de entorno nueva **`PAYMENT_PROVIDER`** (`none` por defecto; `fake`). `fake` solo con `APP_ENV` `local` o `test`: con `production`, la app no arranca (validación de `src/core/env.ts`).
- **Tres pasos** (`09`, 2.8): (a) la transacción de la retención guarda la reserva (con su foto del cálculo) y un `payment_intents` `pending` con referencia propia y el importe; (b) afuera de la transacción, `createCheckout`; (c) se guarda lo que devolvió en el intento. Si (b) falla, la reserva sigue retenida y la pantalla ofrece "Reintentar el pago".
- `handlePaymentUpdate(reference)`: consulta `getPayment` (no cree lo que llega de afuera, `14`, 1), verifica que el importe coincida con el del intento y, en una transacción, aplica el resultado:
  - **Aprobado:** intento `approved`; se **agregan** la venta (desde la foto del cálculo, 4.4) y el cobro (`payments`); la reserva pasa a `confirmed`. Si la retención había vencido, intenta volver a ocupar las mismas franjas; si no hay lugar, se agregan igual la venta y el cobro, se acredita la venta ("Sin lugar al llegar el pago") y la reserva queda `expired` con **saldo a devolver** (A10).
  - **Rechazado o cancelado:** intento así; la reserva sigue retenida hasta su vencimiento (se puede reintentar).
  - **Idempotente:** un intento ya aprobado no se procesa dos veces (y `payments.payment_intent_id` es único).
  - Es el punto de entrada que usa la etapa 5 con los avisos de Mercado Pago.
- Al vencer una retención, su intento pendiente pasa a `expired`.

### 4.7. Componentes nuevos de `src/ui`

| Componente | Qué hace | Paso |
|---|---|---|
| `useLiveQuery` y `LiveStatus` | La **pieza única en vivo** (`02`, 5.d): consulta cada N segundos (10 por defecto), reintenta con espera creciente (1, 2, 4, 8 … hasta 30), actualiza al volver la conexión o la pestaña, no consulta con la pestaña oculta y pide el estado completo. `LiveStatus` muestra "Actualizado hace X s" y, si falla, la franja **"Sin conexión: lo que ves puede estar viejo"** | RS5 |
| `OccupancyBar` | Barra de ocupación (ocupado / capacidad) con el color de A16 y el texto "42 de 60"; con bloqueo, la parte bloqueada rayada | RS5 |
| `HeatGrid` | Grilla de días × horas con celdas de color (vista de semana; en celular, un día por fila con las horas en una tira que se desliza) | RS5 |
| `DayNavigator` | Fecha con flechas "anterior/siguiente", "Hoy" y `DateField` al tocar la fecha | RS5 |
| `QuantityStepper` | Menos / número / más, con mínimo y máximo y botones de 44 px | RS6 |
| `SlotPicker` | Las horas de un día como botones con su color, "Quedan N" y, si se le pasa, el precio de cada hora; las no vendibles deshabilitadas con el motivo | RS6 |
| `MonthCalendar` | Calendario de un mes con el estado de cada día (color) y días no elegibles; un mes por vez en celular | RS8 |
| `StepHeader` | Encabezado de un flujo en pasos ("Paso 2 de 5 · ¿Qué día?") con "Volver" | RS8 |

### 4.8. Configuración `business.bookings`

| Clave | Qué | Inicial | Rango |
|---|---|---|---|
| `holdMinutes` | Minutos de retención de una reserva web sin pagar | 15 | 5 a 60 |
| `horizonDays` | Hasta cuántos días adelante se reserva (y se generan franjas) | 90 | 14 a 365 |
| `receptionCurrentSlotMinutes` | Hasta cuántos minutos después de empezar recepción vende una franja | 20 | 0 a 50 |
| `webCurrentSlotMinutes` | Lo mismo para la web | 0 | 0 a 50 |
| `webMaxPersons` | Tope de personas de una reserva web | 20 | 1 a 100 |
| `customerReprogramHoursBefore` | Hasta cuántas horas antes el cliente reprograma desde el portal | 24 | 0 a 168 |
| `customerReprogramMax` | Cuántas veces puede reprogramar el cliente una reserva | 2 | 0 a 5 |
| `reminderHoursBefore` | Cuántas horas antes sale el recordatorio | 24 | 2 a 72 |
| `defaultArrivalMinutes` | Minutos de llegada anticipada que propone un salto nuevo | 15 | 0 a 60 |

Se edita en `/admin/configuracion`, sección nueva **Reservas** (con `bookings` prendido). Cambiar `horizonDays` encola `slots.sync`.

### 4.9. Ayuda

Categoría **Reservas**. Temas nuevos: "Zonas, aforo y franjas" (RS1, completado en RS2), "Bloquear franjas" (RS2), "El tablero de reservas" (RS5), "Cargar una reserva en recepción" (RS6), "Hacer un descuento" (RS7), "La reserva online" (RS8), "Pausar la venta web" (RS9), "Cancelar o reprogramar una reserva" (RS10), "Avisos a los clientes" (RS11) y "Cerrar un día con reservas" (RS12). Se actualizan "Cargar un producto y sus variantes" (pestaña Salto, RS1), "Horarios de apertura" y "Feriados y días especiales" (las franjas siguen los horarios, RS2; cerrar un día con reservas, RS12) y "Datos y marca del negocio" (sección Reservas de la configuración, RS2).

Preguntas frecuentes nuestras (módulo `bookings`), tres secciones nuevas: **Reservar** (RS8: "¿Cómo reservo?", "¿Cuánto tiempo tengo para pagar?", "¿Cómo sumo medias?", "¿Tengo que decir quién salta?", "¿Puedo reservar para muchos chicos?"), **El día de la visita** (RS9: "¿Cuánto antes tengo que llegar?", "¿Qué muestro en recepción?", "¿Cómo retiro las medias que pagué?") y **Cambios** (RS10: "¿Cómo cambio el día o la hora?", "¿Puedo cancelar?"). Las respuestas que dependen de la configuración usan marcas que se reemplazan al mostrar (`{minutosRetencion}`, `{minutosLlegada}`, `{horasReprogramar}`, desde `business.bookings`); RS8 suma ese reemplazo a la vista de las preguntas frecuentes.

## 5. Plan de cada paso

### RS1. Zonas, reglas de aforo y configuración de salto (4.1)

- **Alcance:** zonas, reglas de aforo (plantillas), configuración de salto del producto, lookup `zones`, permiso `bookings.setup`. **Afuera:** las franjas (RS2); uso exclusivo de la zona y fechas propias de un evento (bloque E).
- **Tablas** (`bookings.ts`, migración `0033`):
  - `zones`: `location_id` FK no nulo; `name` varchar(60) no nulo; `capacity` int no nulo (1 a 2.000); `turnover_minutes` int no nulo, por defecto 10 (5 a 30, de a 5); `color` varchar(20) no nulo, por defecto `blue` (de los colores del tema: `blue`, `green`, `orange`, `purple`, `pink`, `teal`); `position` int no nulo; `archived_at`. Índice (`location_id`, `position`).
  - `slot_templates`: `zone_id` FK no nulo; `name` varchar(60) no nulo; `weekdays` varchar(7) no nulo, por defecto `'1234567'`; `time_from`, `time_to` time nulos; `date_from`, `date_to` date nulos; `holiday_mode` varchar(30) no nulo, por defecto `as_weekday`; `capacity` int nulo (1 a 2.000); `turnover_minutes` int nulo (5 a 30, de a 5); `position` int no nulo; `archived_at`. Al menos uno de los dos (capacidad o recambio). Índice (`zone_id`, `position`).
  - `jump_products`: `product_id` FK no nulo, **único**; `zone_id` FK no nulo; `slot_count` int no nulo, por defecto 1 (1 a 4: "Horas"); `persons_per_unit` int no nulo, por defecto 1 (1 a 20); `requires_consent` boolean no nulo, por defecto verdadero; `arrival_minutes` int no nulo (0 a 60; al crearlo, `defaultArrivalMinutes`); `min_age`, `max_age` int nulos (0 a 99, desde ≤ hasta). Índice `zone_id`.
- **Reglas:** nombre de zona único entre las no archivadas de la sede (sin distinguir mayúsculas ni acentos); archivar una zona falla si la usa un salto no archivado o tiene franjas futuras con reservas ("La usan 2 saltos: pasalos a otra zona antes"); hasta 20 reglas de aforo por zona; ventana de las reglas como la etapa 3 (`weekdays` vacío solo con "Solo feriados"); la configuración de salto solo en productos `timed_service` y solo con `bookings` prendido; `requires_consent` se muestra solo con `consents` prendido (apagado, se guarda verdadero y no se usa); un combo puede tener **un solo** salto entre todas sus opciones de todos sus grupos: `saveBundleOption` (etapa 3) suma esa validación ("Un combo puede incluir un solo salto").
- **Núcleo:** `src/core/bookings/zones.ts` (validaciones), `src/core/bookings/slots.ts` (`resolveTemplate`, usado por RS2), `src/core/bookings/jump.ts` (validación de la configuración).
- **Acciones** (`src/modules/bookings/actions/`): `saveZone`, `archiveZone`, `reorderZones`, `saveSlotTemplate`, `archiveSlotTemplate`, `reorderSlotTemplates` (`bookings.setup`, transaccionales; desde RS2 encolan `slots.sync`); `saveJumpConfig` (`catalog.manage`, módulo propio `bookings`, transaccional, `invalidatesWebContent: true`).
- **Lookup `zones`:** identificador y nombre; sin archivadas; solo con `bookings` prendido.
- **Pantallas:**
  - `/admin/reservas/zonas`: `CardList` de zonas en orden con `ReorderButtons`, cada una con su color, "60 lugares · recambio 10 min" y la cantidad de saltos que la usan; "Nueva zona" y "Editar" en `BottomSheet`. Al tocar una zona, sus **reglas de aforo** como las reglas de precio: lista en orden con `ReorderButtons`, la frase "Se usa la primera que coincide; si ninguna coincide, 60 lugares y 10 minutos de recambio", y "Nueva regla" en `BottomSheet` (nombre, `WeekdayPicker`, `TimeRangeField`, feriados, fechas plegadas, capacidad y recambio). Selector de sede solo con más de una sede activa.
  - Pestaña **Salto** del producto (`/admin/catalogo/[id]`, solo `timed_service` con `bookings`): zona (`LookupSelect` de `zones`), "Horas" (1 a 4), "Personas por unidad" (con la ayuda "por ejemplo, 5 para un Family Pack"), edades plegadas ("Solo para chicos de … a … años"), "Llegar … minutos antes" y "Pide el consentimiento". Sin configuración, la lista de productos muestra el aviso "Falta configurar el salto".
- **Aceptación:** cargar "Área principal" (60 lugares) y "Kids Zone" (20, de 2 a 6 años en su salto); una regla de vacaciones arriba de una de sábados gana en su fecha; un salto "2 horas" con 2 franjas; un combo con dos saltos no se guarda; con `bookings` apagado no aparece la pestaña Salto ni se ejecuta la acción.
- **Pruebas:** unitarias de `resolveTemplate` (orden, ventana, feriado, sin reglas) y de las validaciones; integración de permisos (`bookings.setup`; `catalog.manage` para el salto), módulo apagado, archivar en uso, combo con dos saltos, lookup; e2e a 360 y 768 px: crear una zona con una regla y configurar un salto.
- **Ayuda:** tema "Zonas, aforo y franjas" (zonas y reglas); se actualiza "Cargar un producto y sus variantes" (pestaña Salto).

### RS2. Franjas y bloqueos (4.2)

- **Alcance:** generación y regeneración de franjas, bloqueos, configuración `business.bookings`, permiso `bookings.capacity`. **Afuera:** el tablero (RS5) y el cierre de un día con reservas (RS12).
- **Tablas** (migración `0034`):
  - `time_slots`: `location_id` FK no nulo; `zone_id` FK no nulo; `business_date` date no nulo; `starts_at`, `ends_at` datetime(3) no nulos; `turnover_minutes` int no nulo; `capacity` int no nulo; `blocked_seats` int no nulo, por defecto 0; `occupied` int no nulo, por defecto 0; `outside_hours` boolean no nulo, por defecto falso. **Único (`zone_id`, `starts_at`)**; índices (`location_id`, `business_date`) y (`business_date`, `zone_id`).
  - `slot_blocks`: `location_id` FK no nulo; `zone_id` FK nulo (vacío: todas las zonas de la sede); `date_from`, `date_to` date no nulos (hasta 31 días); `time_from`, `time_to` time nulos (vacíos: todo el día); `seats` int nulo (vacío: **cierre**; con número, lugares que se restan, 1 a 2.000); `reason` varchar(120) no nulo; `archived_at` (bloqueo levantado). Índice (`location_id`, `date_from`).
- **Reglas:** `blocked_seats` de una franja = su capacidad si un bloqueo activo la cierra; si no, la suma de los lugares de los bloqueos activos que la tocan, con tope en la capacidad. Se recalcula **en la misma transacción** al guardar o levantar un bloqueo y al generar. Un bloqueo que deja franjas con más reservas que lugares se guarda igual y avisa: "3 franjas quedan con más reservas que lugares" con el enlace a esas reservas (desde RS12, a "Cerrar un día con reservas").
- **Núcleo:** `planSlots`, `syncSlots` y `blockedSeatsFor` (sección 4.2); `src/core/bookings/sync.ts`.
- **Tareas:** `slots.sync` (datos: sede y rango; la encolan las acciones de zonas, reglas de aforo, horarios, excepciones, feriados y el cambio de `horizonDays`, **en la misma transacción** que el cambio); tarea programada diaria que sincroniza cada sede de hoy a hoy + `horizonDays`.
- **Cambios en lo existente:** las acciones de `src/modules/schedule/actions/schedule-actions.ts` (horarios, excepciones y feriados) y las de RS1 encolan `slots.sync`. Al guardar una excepción `closed` o un horario que deja franjas con reservas afuera, el resultado de la acción trae "Hay 12 reservas en franjas que quedan fuera de horario" (el enlace a RS12 se suma en ese paso).
- **Configuración:** `business.bookings` (sección 4.8) en el registro de configuración y la sección **Reservas** de `/admin/configuracion`.
- **Acciones:** `saveSlotBlock`, `liftSlotBlock` (`bookings.capacity`, transaccionales, con auditoría: cambian lo que se vende); consulta `getSlotsPreview` (`bookings.setup`, solo lectura: franjas de una semana de una zona con su capacidad, para la pantalla de zonas).
- **Pantallas:** `/admin/reservas/bloqueos`: `ListFilters` (activos, levantados), `CardList` con fechas, horas, zona y "Cierre" o "−20 lugares", motivo; "Nuevo bloqueo" en `BottomSheet` (zona o "Todas", fechas, `TimeRangeField`, "Cerrar" o "Restar lugares" con número, motivo). En la zona (RS1), "Ver las franjas de una semana" muestra horas y capacidades (lista por día en celular; `HeatGrid` llega en RS5 y la reemplaza ahí).
- **Aceptación:** con el horario cargado, una zona nueva tiene franjas a 90 días; cerrar un lunes borra sus franjas sin reservas; los cinco ejemplos de 4.2 dan esas franjas; un bloqueo de 20 lugares de 15 a 17 deja 40 libres en las franjas de 15 y 16; levantarlo los devuelve; generar dos veces no duplica.
- **Pruebas:** unitarias de `planSlots` (los cinco ejemplos, recambio por regla, feriado con `include` y `exclude`, horizonte) y de `blockedSeatsFor`; integración de `syncSlots` (crea, actualiza, borra, marca fuera de horario con reservas creadas a mano en la prueba, no baja capacidad bajo lo ocupado, no toca pasadas, idempotente), de la tarea encolada en la misma transacción que el cambio de horario (cortada a propósito: no queda la tarea), de permisos y auditoría de los bloqueos; e2e a 360 px: cargar un bloqueo y verlo en la lista.
- **Ayuda:** tema "Bloquear franjas"; "Zonas, aforo y franjas" suma cómo salen las franjas del horario; se actualizan "Horarios de apertura", "Feriados y días especiales" y "Datos y marca del negocio" (sección Reservas).

### RS3. Ventas (5.1, adelantada)

- **Alcance:** las tablas y el núcleo de la venta que usa la reserva (sección 4.4). **Afuera:** pagos (RS8), cajas y venta de mostrador (bloque B), comprobantes (bloque C), cuentas de mesa y subcuentas (entrega 2), reportes (etapa 5).
- **Tablas** (`sales.ts`, migración `0035`):
  - `number_sequences` (técnica): `id`, `scope` varchar(60) no nulo **único**, `last_number` int no nulo, por defecto 0, `updated_at`.
  - `sales` (ventas y notas de crédito internas): `kind` varchar(30) no nulo (`sale`, `credit`); `number` int no nulo, **único por `kind`** (dos numeraciones); `credits_sale_id` FK `sales` nulo (la venta que acredita; obligatorio en `credit`, vacío en `sale`; **único**: una venta se acredita una sola vez); `reason` varchar(200) nulo (obligatorio en `credit`); `location_id` FK no nulo; `booking_id` char(26) nulo (la FK la agrega RS4); `business_date` date no nulo; `context` varchar(30) no nulo (`booking` en esta etapa); `channel` varchar(30) no nulo (`web`, `pos`); `customer_id` FK nulo; `organization_id` FK nulo; `list_total`, `discount_total`, `total` decimal(12,2) no nulos (negativos en `credit`). **Sin estado ni total cobrado:** se calculan (4.4). Índices `business_date`, `booking_id`, `customer_id`.
  - `sale_items`: `sale_id` FK no nulo; `parent_item_id` FK `sale_items` nulo; `credits_item_id` FK `sale_items` nulo (en una nota de crédito, la línea que acredita); `product_id` FK no nulo; `product_variant_id` FK nulo; `product_name` varchar(120) no nulo; `variant_name` varchar(60) nulo; `business_unit_id` FK no nulo; `vat_rate` varchar(10) no nulo; `quantity` int no nulo (siempre positiva); `unit_list_price`, `list_total`, `discount_total`, `total` decimal(12,2) no nulos (importes negativos en una nota de crédito); `price_source` varchar(30) no nulo (`rule`, `variant`, `base`, `component`); `price_rule_name` varchar(60) nulo; `use_at` datetime(3) nulo. **Sin estado ni datos de entrega:** una línea no se anula, se acredita; la entrega de las medias la registra el bloque A en su propia tabla (punto 1 de 2.4). Índices `sale_id`, `parent_item_id`, `credits_item_id`, `product_id`.
  - `sale_discounts`: `sale_id` FK no nulo; `sale_item_id` FK no nulo; `kind` varchar(30) no nulo (`promotion`, `manual`); `promotion_id` FK nulo; `label` varchar(80) no nulo; `percent` decimal(5,2) nulo; `amount` decimal(12,2) no nulo (negativo en una nota de crédito); `scope` varchar(30) no nulo (`item`, `sale`); `discount_group` char(26) nulo; `reason` varchar(200) nulo; `authorized_by` char(26) nulo (persona del personal). Índices `sale_id`, `sale_item_id`.
  - Las tres van a `APPEND_ONLY_TABLES` (4.1).
- **Núcleo:** `src/core/sales/snapshot.ts` (`saleLinesFromQuote`), `numbering.ts` (`nextNumber`), `service.ts` (`createSale(tx, …)`, `creditSale(tx, …)`, `rebillBooking(tx, …)`; solo `INSERT`), `balance.ts` (`bookingBalance`, `saleBalance`, puros, 4.4), `totals.ts`. Sin acciones ni pantallas en este paso: lo usa RS4.
- **Aceptación:** una venta de prueba desde el resultado de `quoteCart` del ejemplo 2x1 de la etapa 3 guarda tres líneas con la foto, el descuento de la promo en `sale_discounts` y los totales; un combo "Salto + medias" guarda la línea del combo y dos hijas en cero; su nota de crédito deja saldo cero y no toca la venta; acreditar dos veces falla; dos ventas a la vez reciben números consecutivos distintos; la numeración de notas de crédito es aparte.
- **Pruebas:** unitarias de `saleLinesFromQuote` (promos, combo con hijas, regla con nombre), de los totales y de `bookingBalance` (los cuatro ejemplos de 4.4); integración de `nextNumber` en paralelo (sin repetidos ni huecos, por numeración), de `createSale` cortada a propósito (no queda nada ni se consume el número), de `creditSale` (espejo exacto, una sola vez) y de `rebillBooking`; **prueba estructural** de que ningún código hace `update` ni `delete` sobre `sales`, `sale_items`, `sale_discounts` (ni `payments`, desde RS8) y de que están en `APPEND_ONLY_TABLES`; **prueba contra la base** de que el usuario de la app no puede modificarlas; la fusión de dos fichas con ventas no toca las ventas y la prueba estructural de la etapa 2 acepta `sales.customer_id` como exenta (nota de abajo).
- **Nota sobre la fusión:** la fusión de fichas (etapa 2) mueve `customer_id` de la ficha descartada a la que sobrevive, y eso es un `UPDATE` sobre `sales`. Como el usuario de la app no puede modificar `sales`, la fusión lo hace con el mismo mecanismo que ya usa la etapa 2 para las tablas protegidas (`NO_DELETE_TABLES` admite `UPDATE`; `APPEND_ONLY_TABLES` no). **Aprobado por el usuario (2026-12-05):** las ventas guardan el cliente tal como era (foto del momento) y **no se mueven** al fusionar; la reserva sí se mueve, y el historial de compras de un cliente se arma por sus reservas y por las fichas fusionadas en él (`merged_into_id`). `sales.customer_id` se suma a `MERGE_EXEMPT_REFERENCES` con ese motivo.
- **Ayuda:** ninguna (sin pantalla propia).

### RS4. Motor de disponibilidad y de reserva (4.3)

- **Alcance:** reservas, ítems, asignaciones, participantes, retención y vencimiento, consulta de disponibilidad, la clave foránea de las firmas. **Afuera:** pantallas (RS5 en adelante).
- **Tablas** (migración `0036`):
  - `bookings`: `code` varchar(10) no nulo **único**; `location_id` FK no nulo; `customer_id` FK nulo (vacío: "Sin datos", solo recepción); `organization_id` FK nulo (bloque F); `channel` varchar(30) no nulo (`web`, `reception`, `phone`); `status` varchar(30) no nulo; `held_until` datetime(3) nulo; `starts_at` datetime(3) no nulo (inicio de la visita); `business_date` date no nulo (día de la visita); `persons` int no nulo (personas que ocupan aforo); `quote_snapshot` json nulo (la foto del cálculo de una reserva web retenida, 4.4; se conserva después como registro de lo que se le mostró al cliente); `notes` varchar(500) nulo (internas, nunca en la web); `cancelled_at` datetime(3) nulo; `cancel_reason` varchar(200) nulo; `expired_at` datetime(3) nulo; `reprogram_count` int no nulo, por defecto 0; `customer_reprogram_count` int no nulo, por defecto 0. Índices (`location_id`, `business_date`), (`customer_id`, `starts_at`), (`status`, `held_until`).
  - `booking_items`: `booking_id` FK no nulo; `product_id` FK no nulo; `zone_id` FK no nulo; `starts_at`, `ends_at` datetime(3) no nulos; `slot_count` int no nulo; `persons` int no nulo; `status` varchar(30) no nulo, por defecto `active` (`active`, `cancelled`). Índices `booking_id`, (`zone_id`, `starts_at`).
  - `booking_slot_allocations`: `booking_item_id` FK no nulo; `time_slot_id` FK no nulo; `persons` int no nulo. Único (`booking_item_id`, `time_slot_id`); índice `time_slot_id`.
  - `booking_participants`: `booking_id` FK no nulo; `participant_id` FK no nulo. Único (`booking_id`, `participant_id`). (El bloque A suma los anónimos, el check-in y la firma usada.)
  - Claves foráneas nuevas: `consent_signatures.booking_id` → `bookings` (U13) y `sales.booking_id` → `bookings`.
- **Núcleo** (`src/core/bookings/`): `codes.ts` (A15, reintenta si choca), `availability.ts` (4.3, puro), `capacity.ts` (4.3: el **único** que escribe `occupied` y asignaciones), `rules.ts` (qué se puede reservar, A12; vendible por canal; edades, A14; personas por línea), `service.ts`:
  - `createBooking(tx, input)`: entrada: sede, canal, cliente (opcional solo en recepción), líneas (`productId`, `variantId`, `quantity`, selección del combo), **una hora de inicio** (A11), participantes, descuentos (desde RS7) y, en la web, `hold: true`. Pasos: valida productos y reglas (A12, A14; los participantes tienen que ser de la familia del cliente, `customer_participants`); calcula lo que necesita cada zona y franja; **`quoteCart`** con `useAt` = la hora de inicio para todas las líneas, `purchasedAt` = ahora y el canal (`web` o `pos`); `reserveSlots`; reserva, ítems y participantes; en recepción, estado `confirmed` y `createSale` (4.4); en la web, estado `pending_payment` con `held_until` y la foto del cálculo en `quote_snapshot` (sin venta). Todo en la transacción de la acción. (La relación entre la línea de la reserva y la de la venta se lee por el producto y la venta vigente de la reserva; `booking_items` no apunta a `sale_items`, porque una reprogramación cambia la venta y la línea de la reserva no se reescribe por eso.)
  - `expireHolds(tx, now)`: vence las retenidas pasadas, libera sus franjas y vence su intento de pago (desde RS8). No hay venta que acreditar.
  - `getAvailability(db, { locationId, date | month, lines, channel })`: por hora, el lugar libre de la línea más exigente y el estado (A16); por día, si hay al menos una hora vendible.
- **Tareas programadas:** `bookings.expire_holds` (cada minuto) y `bookings.check_occupancy` (diaria, 4.3).
- **Aceptación:** reservar 4 personas a las 15 en "Área principal" deja 56 libres; un "2 horas" ocupa las franjas de 15 y 16; un combo "Salto + medias" ocupa por su salto; dos reservas a la vez por el último lugar: una sola entra; una retenida vencida deja de contar sin esperar la tarea; un salto sin configurar da el error claro; un paquete de evento no se reserva.
- **Pruebas:** unitarias de `availability` (franjas seguidas, bloqueadas, fuera de horario, retenidas vencidas, canal y minutos de la franja en curso) y de `rules` (combo con salto, edades, participantes de otra familia); **integración de concurrencia contra MySQL**: dos transacciones en paralelo por el último lugar (una falla con el error de lugar), dos reservas que se cruzan en franjas de orden inverso (sin bloqueo cruzado gracias al orden; si la base lo detecta, el reintento la resuelve), 20 reservas en paralelo por 10 lugares (entran 10); `createBooking` **cortada a propósito** después de ocupar (no queda ocupación, venta ni número); una retenida web no crea venta y su foto del cálculo coincide con `quoteCart`; vencimiento perezoso dentro de `reserveSlots`; `check_occupancy` corrige un contador desfasado; la clave foránea de las firmas existe; fusión con los dos chicos en la misma reserva; prueba estructural de que solo `capacity.ts` escribe `occupied` y de que `createBooking` usa `quoteCart`.
- **Ayuda:** ninguna todavía (la suman las pantallas).

### RS5. Pieza en vivo y tablero (4.8)

- **Alcance:** `useLiveQuery`, `LiveStatus`, el tablero (día, semana, ahora), la búsqueda de reservas, permiso `bookings.view`, el menú (A23). **Afuera:** el check-in y el aforo en vivo de quienes ya entraron (bloque A); cargar una reserva (RS6).
- **Consultas de solo lectura** (`bookings.view`, módulo `bookings`, permitidas en un puesto con PIN): `getBoardDay` (sede y fecha: por zona, sus franjas con capacidad, bloqueado, ocupado, estado y la lista resumida de reservas: código, responsable o "Sin datos", personas, productos, estado, "A cobrar $X"), `getBoardWeek` (sede, zona y semana: ocupación por día y hora), `getBoardNow` (por zona: la franja en curso y la próxima, con reservado y capacidad), `searchBookings` (código, o nombre, documento o teléfono del responsable; las próximas primero; 20 por página). Cada una devuelve el **estado completo** de lo que muestra (`02`, 5.d, regla 3).
- **Pantalla** `/admin/reservas` con `Tabs` **Ahora**, **Día** (por defecto) y **Semana**, `LiveStatus` arriba (consulta cada 10 s) y `SearchBar` "Buscar por código o cliente":
  - **Día:** `DayNavigator`; una columna por zona en tablet y escritorio, una zona por vez (con `Select`) en celular; cada franja como tarjeta con la hora ("15:00 a 15:50"), `OccupancyBar` y, si hay, "Bloqueo: cumpleaños privado". Tocarla abre un `BottomSheet` con sus reservas (cada una lleva al detalle) y los botones "Nueva reserva a esta hora" (RS6, con `bookings.create`) y "Bloquear" (con `bookings.capacity`).
  - **Semana:** `HeatGrid` de la zona elegida, con la ocupación de cada franja; tocar un día va a la vista Día.
  - **Ahora:** por zona, números grandes "42 de 60" de la franja en curso y la próxima, con su barra.
- **Componentes:** `useLiveQuery`, `LiveStatus`, `OccupancyBar`, `HeatGrid`, `DayNavigator` (4.7). `HeatGrid` reemplaza la vista de franjas de la zona de RS2.
- **Aceptación:** con reservas cargadas por el núcleo, el día muestra cada franja con su barra y su color; una reserva hecha en otra pestaña aparece sola en menos de 15 s; con la red cortada aparece "Sin conexión" y al volver se actualiza sola; con la pestaña oculta no consulta; "Reservas" es la primera entrada del menú y está en la barra de abajo.
- **Pruebas:** de componente de `useLiveQuery` (espera creciente, pestaña oculta, vuelta de la conexión, estado completo) y de `OccupancyBar` (colores de A16); integración de las consultas (permisos, módulo apagado, sede, que no devuelvan notas internas de los clientes ni datos de salud); e2e a 360 y 768 px: ver el día, abrir una franja, cortar la red con Playwright y ver "Sin conexión" y la recuperación; la prueba de "todas las pantallas sin desborde" suma el tablero; las pruebas del menú de la etapa 0 se actualizan al nuevo orden.
- **Ayuda:** tema "El tablero de reservas".

### RS6. Carga rápida en recepción (4.5)

- **Alcance:** cargar una reserva en recepción, detalle de la reserva, participantes y notas, permiso `bookings.create`. **Afuera:** descuentos (RS7), cancelar y reprogramar (RS10), cobrar (bloque B).
- **Acciones:** `createReceptionBooking` (`bookings.create`, transaccional, **idempotente**, permitida con PIN; canal `reception` o `phone`), `updateBookingParticipants` y `updateBookingNotes` (`bookings.create`; reservas no canceladas ni vencidas); consultas `quoteReceptionBooking` (el resumen con `quoteCart`, solo lectura, 60 por minuto) y `getReceptionAvailability` (horas de un día para las líneas elegidas, con el canal `pos`).
- **Pantalla** `/admin/reservas/nueva` (desde el tablero, con fecha y hora ya puestas), **un solo formulario de arriba hacia abajo**:
  1. **Cliente:** el buscador de clientes de la etapa 2 (documento, teléfono, email o nombre); elegido, aparece con su familia. "Cliente nuevo" abre el alta rápida de la etapa 2 sin salir de la pantalla. "Sin datos" es un botón secundario (punto 6 de 2.3).
  2. **Qué:** botones grandes con los saltos y combos con salto que se venden en el local, cada uno con `QuantityStepper`; debajo, "Medias y otros" (productos `resale` del local) con su talle en botones de un toque.
  3. **Cuándo:** `DayNavigator` (hoy por defecto) y `SlotPicker` con las horas vendibles para las líneas elegidas.
  4. **Quiénes** (plegado, con `FoldSection`): la familia del cliente con casillas y el estado del consentimiento de cada chico (`StatusBadge`, de la cobertura de la etapa 2); "N sin nombre" se calcula solo. Si un chico no tiene la edad del salto, aviso "Lucía tiene 8 años; Kids Zone es de 2 a 6" con "Seguir igual".
  5. **Resumen** (del servidor): líneas con su precio y de dónde sale, promociones, total; "Canal: Recepción / Teléfono o WhatsApp" plegado; botón **"Confirmar reserva"**.
  - Resultado: código grande, "A cobrar $X en el local" y "Ver la reserva".
- **Pantalla** `/admin/reservas/[code]`: estado, día y hora, zona, productos y medias, personas y participantes (editar), responsable (enlace a su ficha con `customers.view`), **saldo** (4.4: "A cobrar $X", "Pagada", "A devolver $X" o "Sin cargo") y, plegados, sus documentos en orden (ventas y notas de crédito con número, fecha, líneas, promociones, descuentos y total; cobros), notas internas y QR del código. Botones que suman los pasos siguientes (descuento, cancelar, reprogramar, avisar).
- **Aceptación:** con un cliente que vuelve, una reserva de 2 chicos a la hora siguiente se carga en **menos de 8 toques** después de buscarlo; "Sin datos" con 3 personas también; los chicos de la familia aparecen sin volver a cargarlos; la franja en curso se vende hasta 20 minutos después de empezar; un doble toque en "Confirmar" crea una sola reserva.
- **Pruebas:** integración de `createReceptionBooking` (permisos, módulo, idempotencia, cliente opcional, participantes de otra familia rechazados, franja en curso, canal `phone`), de las consultas y de `updateBookingParticipants`; e2e a 768 px (tablet de recepción) y 360 px: cliente que vuelve con dos chicos y medias, y "Sin datos"; contar los toques en la prueba.
- **Ayuda:** tema "Cargar una reserva en recepción".

### RS7. Descuentos inmediatos (4.6)

- **Alcance:** descuentos manuales por ítem y por reserva, topes por rol, autorización con PIN, permiso con valor. **Afuera:** cortesías y descuentos de mostrador (bloque B).
- **Permiso** `bookings.discount` con `hasValue: true` y **`defaultValues`** (admin 100, manager 30, reception 10): el catálogo suma `defaultValues` y la asignación por defecto guarda el valor. La pantalla de roles y la de permisos extra ya editan el valor (etapa 0); se prueba.
- **Autorización por encima del tope:** `defineAction` suma a `approval` una función `requiredValue(input)` que devuelve el porcentaje que hace falta; el tope efectivo del operador (el mayor entre su rol y sus extras) se compara con ese valor y, si no alcanza, pide el PIN de alguien cuyo tope sí alcance (`ApprovalDialog`). La auditoría guarda a los dos.
- **Núcleo:** `applyManualDiscounts` (sección 4.5); `createBooking` y `rebillBooking` los aplican después de `quoteCart`.
- **Acciones:** los descuentos viajan en `createReceptionBooking` (RS6) y en `setBookingDiscounts` (`bookings.discount`, transaccional, idempotente, con PIN; solo en una reserva confirmada **sin cobros** o con algo por cobrar, y en ese caso hasta lo pendiente (cambio del 2026-12-08): recalcula con `quoteCart` y los descuentos y pasa por `rebillBooking`: nota de crédito de la venta vigente y venta nueva). Todo descuento manual va a `audit_log` (quién, quién autorizó, motivo, porcentaje y monto).
- **Pantalla:** en el resumen de la carga rápida y en el detalle de la reserva, "Hacer un descuento" abre un `BottomSheet`: "A toda la reserva" o una línea, "Porcentaje" o "Monto", el valor, el motivo (obligatorio) y la vista del resultado ("$20.000 → $18.000 · 10 %"). Si supera el tope: "Necesitás la autorización de alguien con un tope mayor" y `ApprovalDialog`. El precio de lista sigue a la vista, tachado.
- **Aceptación:** los tres ejemplos de 4.5; recepción hace 10 % sola y 15 % con el PIN del encargado; el encargado no autoriza 50 %; un descuento a una reserva pagada no se puede.
- **Pruebas:** unitarias de `applyManualDiscounts` (reparto, redondeo en la última línea, monto mayor que lo que queda, porcentaje efectivo, por ítem y por reserva juntos); integración del tope por rol y por extra (vale el mayor), de la autorización con PIN (alcanza y no alcanza), de la auditoría, de `defaultValues` en un despliegue nuevo y del rechazo con venta pagada; e2e a 768 px: descuento con autorización.
- **Ayuda:** tema "Hacer un descuento".

### RS8. Reserva web (4.4, parte 1)

- **Alcance:** el flujo `/reservar`, la retención con sus límites, el pago simulado, `payment_intents` y `payments`, la pantalla final, el botón "Reservar" (A20), las preguntas frecuentes de **Reservar**. **Afuera:** "Mis reservas" (RS9), Mercado Pago y la seña (etapa 5).
- **Tablas** (migración `0037`):
  - `payment_intents` (el intento; cambia de estado; `NO_DELETE_TABLES`): `booking_id` FK no nulo; `amount` decimal(12,2) no nulo; `provider` varchar(30) no nulo (`fake`; la etapa 5 suma `mercadopago`); `status` varchar(30) no nulo (`pending`, `approved`, `rejected`, `cancelled`, `expired`); `provider_payment_id` varchar(100) nulo; `checkout_url` varchar(500) nulo; `expires_at` datetime(3) no nulo (= `held_until`). Único (`provider`, `provider_payment_id`); índices `booking_id`, `status`.
  - `payments` (el cobro; **solo se agrega**, `APPEND_ONLY_TABLES`): `sale_id` FK no nulo; `booking_id` FK nulo; `payment_intent_id` FK nulo, **único**; `amount` decimal(12,2) no nulo (la etapa 5 registra una devolución como un cobro negativo que apunta al original); `is_deposit` boolean no nulo, por defecto falso; `method` varchar(30) no nulo (`online` en esta etapa); `provider` varchar(30) nulo; `provider_payment_id` varchar(100) nulo; `business_date` date no nulo; `paid_at` datetime(3) no nulo. Índices `sale_id`, `booking_id`.
- **Proveedor:** `src/core/providers/payments/` con `none` y `fake` (sección 4.6); `PAYMENT_PROVIDER` en `src/core/env.ts`, `.env.example` (solo el nombre y el valor `none`, sin datos reales) y `docs/operacion/`.
- **Acciones:**
  - Públicas (sin sesión, con límite por IP, A18 y A19): `getWebBookingOptions` (saltos y combos con salto con `sell_web` y configurados, adicionales `resale` con `sell_web`, con nombre, descripción corta, imagen y "Desde $X"), `getWebAvailability` (mes o día para las líneas elegidas: solo colores y "Quedan N" con 10 o menos), `quoteWebBooking` (el total de cada hora de un día, o el resumen de una hora, con `quoteCart` canal `web`).
  - De cliente (`customer`, pertenencia): `holdWebBooking` (captcha, límites de A18, cliente con datos completos y términos aceptados de la etapa 2; transaccional e idempotente; crea la reserva retenida con su foto del cálculo y el intento de pago; después, afuera de la transacción, `createCheckout` y guarda el resultado), `cancelWebHold` (el cliente suelta su retención), `retryWebPayment` (vuelve a pedir el checkout si la retención sigue).
  - Del proveedor simulado: `/reservar/pago-simulado/[reference]` (solo con `fake`; con otro proveedor, 404) con "Aprobar" y "Rechazar", que llaman a `handlePaymentUpdate` (sección 4.6).
- **Pantallas** (`src/app/(public)/reservar/`), con `StepHeader`:
  1. **¿Qué querés reservar?** Tarjetas de los saltos y combos con `QuantityStepper` (personas o unidades).
  2. **¿Qué día?** `MonthCalendar` con los días vendibles en color.
  3. **¿A qué hora?** `SlotPicker` con el total de cada hora y "Quedan N".
  4. **¿Sumás medias?** Adicionales con `QuantityStepper` ("El talle lo elegís al llegar"); "No, gracias".
  5. Si no entró: "Para reservar, entrá con tu cuenta" (Google o usuario, etapa 0). Lo elegido se guarda en el navegador (`sessionStorage`, solo productos, cantidades, fecha y hora; nunca datos personales) y se retoma al volver.
  6. **¿Quiénes saltan?** (opcional) La familia del cliente con casillas, "Agregar un chico" (sección Familia de la etapa 2) y "Lo digo después".
  7. **Resumen:** líneas, promociones ("2x1 · −$10.000"), total, "Llegá 15 minutos antes", captcha y **"Reservar y pagar"**. Lleva al checkout del proveedor.
  - **Pantalla final** `/reservar/listo/[code]` (solo el dueño): con la reserva pendiente, la cuenta regresiva ("Tenés 14:32 para pagar"), "Pagar" y "Cancelar"; consulta con `useLiveQuery` hasta que queda confirmada; confirmada: código, QR, día, hora, "Llegá N minutos antes", consentimiento pendiente de cada chico con "Firmar ahora" (firma desde el celular de la etapa 2) y "Ver mis reservas". Vencida: "Se venció el tiempo para pagar" y "Volver a reservar"; vencida con saldo a devolver: "Tu pago llegó tarde y el lugar ya no estaba: te lo devolvemos".
  - Con proveedor `none` o `bookings` apagado, `/reservar` muestra "Por ahora reservá por WhatsApp o en el local" con el WhatsApp del negocio, y el botón de la web no lleva ahí (A20).
- **Aceptación:** con `fake`, un cliente con Google reserva 2 personas y 2 medias para el sábado a las 15 y queda confirmada al aprobar; sin pagar, a los 15 minutos se libera; el pago aprobado después del vencimiento con la franja llena queda "a devolver"; un tercer intento de retener con dos activas falla con el mensaje; 21 personas no se pueden; con el producto pausado para la web no aparece; la disponibilidad pública no muestra reservas.
- **Pruebas:** unitarias del proveedor `fake`, de la validación de `PAYMENT_PROVIDER` (con `production` y `fake`, no arranca) y de la cuenta regresiva; integración de `holdWebBooking` (captcha, límites por cliente e IP, tope de personas, datos incompletos, términos sin aceptar, idempotencia, cortada a propósito), de `handlePaymentUpdate` (aprobado, rechazado, repetido, tardío con y sin lugar), de la pertenencia de `/reservar/listo/[code]` (otro cliente no la ve), de las consultas públicas (campos que devuelven y límites) y del módulo apagado; e2e a 360 px: el recorrido completo con `fake`, el vencimiento (con el reloj de la prueba) y el retome después de entrar.
- **Ayuda:** tema "La reserva online" (cómo la ve el cliente, cuánto se retiene, qué hacer con un pago "a devolver"); preguntas frecuentes de la sección **Reservar** (sección 4.9) con el reemplazo de marcas en la vista de preguntas frecuentes.

### RS9. "Mis reservas" y pausa rápida (4.4, parte 2)

- **Alcance:** las reservas en el portal del cliente; la pantalla de venta web del encargado (U12); las preguntas frecuentes de **El día de la visita**. **Afuera:** reprogramar desde el portal (RS10).
- **Portal** (`customer`, cada consulta filtra por el cliente de la sesión, `14`, 2.1):
  - `/cuenta/reservas`: **Próximas** y **Anteriores**, cada una con día, hora, productos, personas y estado (`StatusBadge`); las retenidas, con "Pagar" (vuelve a la pantalla final).
  - `/cuenta/reservas/[code]`: lo de la pantalla final confirmada (QR, llegada, consentimientos con "Firmar", medias "para retirar en recepción") más los participantes (editar mientras no empezó, solo de su familia) y "Para cancelar, escribinos" con el WhatsApp del negocio.
  - La página principal de la cuenta suma "Tu próxima reserva" arriba.
  - Acción `updateMyBookingParticipants` (`customer`, pertenencia, solo reservas propias no empezadas).
- **Venta web** `/admin/catalogo/venta-web` (`catalog.web_pause`, permitido en un puesto con PIN y **siempre pide el PIN**): lista de los productos que se venden en la web (saltos, combos y adicionales) con `SwitchField` "Se vende en la web" y, debajo de cada uno, sus talles o variantes con su propio interruptor. Acciones `quickSetWebSale` y `quickSetVariantActive` (auditoría, `invalidatesWebContent: true`); no tocan nada más del producto.
- **Aceptación:** el cliente ve solo sus reservas (un código ajeno da "No encontramos esa reserva"); edita los chicos de una reserva próxima; el encargado pausa las medias para la web con su PIN y desaparecen del paso 4 de `/reservar`; apaga el talle L y recepción ya no lo ofrece.
- **Pruebas:** integración de pertenencia (lista, detalle y acción con el código de otro cliente), de los permisos y la auditoría de la venta web (siempre pide PIN), del efecto en `getWebBookingOptions`; e2e a 360 px: "Mis reservas" con una confirmada; pausa con PIN.
- **Ayuda:** tema "Pausar la venta web"; preguntas frecuentes de **El día de la visita**.

### RS10. Cancelación, reprogramación y vencimientos (4.7)

- **Alcance:** cancelar y reprogramar desde el sistema interno, reprogramar desde el portal (punto 4 de 2.3), vencimientos (la tarea de RS4 ya existe; acá se ve el resultado), permiso `bookings.cancel`. **Afuera:** devolver dinero (etapa 5); cancelar desde el portal (2.4, punto 4).
- **Núcleo** (`src/core/bookings/service.ts`):
  - `cancelBooking(tx, { reason })`: libera las franjas y **acredita la venta vigente** (nota de crédito con el motivo, 4.4). Sin cobros, el saldo queda en cero ("Sin cargo"); con cobros, queda **"A devolver $X"** (la devolución la hace la etapa 5, como un cobro negativo). La reserva pasa a `cancelled`. `audit_log`.
  - `reprogramBooking(tx, { startsAt, by })`: mismos productos, personas y participantes, a otra hora o día. En una sola transacción: bloquea las franjas viejas y nuevas **juntas en el orden de 4.3**, libera las viejas, ocupa las nuevas y vuelve a calcular con `quoteCart` (`useAt` = la nueva hora; `purchasedAt` = el momento de la compra original, así la ventana de venta de una promo sigue valiendo) más los descuentos manuales que tenía. Los ítems de la reserva cambian su hora (son operación, no dinero). El dinero:
    - **Sin cobros:** `rebillBooking` (nota de crédito de la venta vigente y venta nueva), cambie o no el precio.
    - **Con cobros y el nuevo total mayor:** `rebillBooking`; el saldo queda "A cobrar $X" por la diferencia, en el local (punto 4 de 2.3).
    - **Con cobros y el nuevo total igual o menor:** no se emite nada (sin devolución, `18`, 2.5); la venta pagada sigue vigente.
    - `reprogram_count` + 1 (y `customer_reprogram_count` si lo hizo el cliente). `audit_log` con antes y después.
- **Acciones:** `cancelBooking` y `reprogramBooking` (`bookings.cancel`, transaccionales, idempotentes, con PIN; motivo obligatorio al cancelar); `reprogramMyBooking` (`customer`, pertenencia): solo reservas confirmadas y pagadas, hasta `customerReprogramHoursBefore` antes, hasta `customerReprogramMax` veces y **solo si el nuevo total es igual o menor**; si sube: "El nuevo horario cuesta $X más. Pedile el cambio a recepción" con el WhatsApp del negocio. Consulta `quoteReprogram` (el total de cada hora para comparar, staff y cliente).
- **Pantallas:** en el detalle de la reserva (staff), "Reprogramar" abre `DayNavigator` y `SlotPicker` con la diferencia de cada hora ("+$2.000", "Mismo precio") y "Cancelar" pide el motivo con `ConfirmDialog`; en "Mis reservas", "Cambiar día u hora" con lo mismo, mostrando solo las horas que no suben el precio (las que suben, deshabilitadas con "Cuesta más: pedíselo a recepción"). Las vencidas y canceladas se ven con su motivo.
- **Aceptación:** los cuatro ejemplos de 4.4; reprogramar una reserva sin pagar de las 15 a las 17 libera la de las 15 y deja nota de crédito y venta nueva; pasar una reserva pagada con 2x1 a un horario sin promo deja "A cobrar" la diferencia en el local; el cliente no puede reprogramar a 23 horas ni a un horario más caro; cancelar una pagada deja "A devolver"; ninguna venta ni línea cambia (solo se agregan documentos); dos reprogramaciones cruzadas entre dos reservas no se traban.
- **Pruebas:** unitarias de la comparación de totales y de las reglas del portal (horas antes, veces, precio); integración de cancelar (con y sin cobros: saldo cero o a devolver), reprogramar (sin cobros, con cobros más caro y más barato, con promo que deja de valer, con descuento manual, a una franja llena, cruzadas en paralelo), cortada a propósito (no queda nota de crédito sin venta nueva ni al revés), permisos, pertenencia del portal, auditoría; e2e a 768 px (staff) y 360 px (portal).
- **Ayuda:** tema "Cancelar o reprogramar una reserva"; preguntas frecuentes de **Cambios**.

### RS11. Avisos (4.9)

- **Alcance:** las plantillas y las tareas de los avisos, "Avisar por WhatsApp" (A24). **Afuera:** WhatsApp por API (después), marketing.
- **Plantillas nuevas** (`src/core/email/templates.ts`, con el nombre del negocio de la configuración): `booking-confirmed` (código, QR como imagen adjunta o enlace a "Mis reservas", día, hora, productos, "Llegá N minutos antes", consentimientos pendientes con enlace), `booking-reminder` (lo mismo, `reminderHoursBefore` antes), `booking-reprogrammed` y `booking-cancelled`. Solo a reservas con responsable con email.
- **Tareas:** al confirmar (en la misma transacción) se encola `booking-confirmed` y el recordatorio con `run_at` = inicio − `reminderHoursBefore` (si queda en el pasado, no se encola); al reprogramar se reemplaza el recordatorio; al cancelar o vencer, se descarta. La tarea del recordatorio verifica al correr que la reserva siga confirmada y a la misma hora. Sin proveedor de email, `notifications_log` las registra como no enviadas (comportamiento de la etapa 0).
- **"Avisar por WhatsApp"** en el detalle de la reserva (staff, con responsable con teléfono): abre `https://wa.me/<teléfono>?text=<texto>` con el texto armado en el servidor (día, hora, código, llegada); el teléfono sale de la ficha, nunca de la URL de la pantalla. Se registra en `notifications_log` como canal `whatsapp_link`.
- **Aceptación:** una reserva confirmada encola los dos avisos; reprogramarla mueve el recordatorio; cancelarla lo descarta; sin proveedor, quedan registrados como no enviados; con el proveedor de prueba de la etapa 0, el email sale con los datos correctos.
- **Pruebas:** unitarias de las plantillas (sin datos de otros, consentimientos pendientes, llegada); integración de las tareas (encolar en la misma transacción, mover, descartar, verificación al correr) y del texto de WhatsApp; ninguna e2e nueva (se ve en la de RS6).
- **Ayuda:** tema "Avisos a los clientes" (qué sale, cuándo, y que sin servicio de email se usa "Avisar por WhatsApp").

### RS12. Cerrar un día con reservas (4.10)

- **Alcance:** cerrar un día (o un tramo) que ya tiene reservas, ver las afectadas, reprogramarlas o cancelarlas en bloque y avisar. **Afuera:** devolver dinero (etapa 5).
- **Pantalla** `/admin/reservas/cierre` (`bookings.capacity`; se abre desde el tablero, desde un bloqueo que dejó reservas excedidas y desde el aviso de los horarios de RS2): (1) qué se cierra: fecha, todo el día o un tramo, todas las zonas o una, motivo; (2) **las reservas afectadas** (las de franjas `outside_hours` o cerradas), con responsable, personas, pagada o no; (3) qué hacer: **"Pasarlas a otro día"** (elegir el día: cada una va a la misma hora y zona si hay lugar; las que no entran quedan en una lista para resolver una por una con "Reprogramar") o **"Cancelarlas"** (las pagadas quedan "a devolver"); (4) avisar: con email, se encolan los avisos de RS11; sin email, una lista con "Avisar por WhatsApp" por cada una, que se marca al tocarla.
- **Acciones:** `closeDayWithBookings` (`bookings.capacity`, transaccional, con PIN y auditoría): crea la excepción `closed` (todo el día) o el bloqueo de cierre (un tramo o una zona) y sincroniza las franjas; `bulkReprogramBookings` y `bulkCancelBookings` (`bookings.capacity` y `bookings.cancel`): cada reserva en **su propia transacción** (una que falla no frena a las demás) con el resultado por reserva; idempotentes.
- **Aceptación:** cerrar un sábado con 12 reservas las lista; pasarlas al domingo mueve las que entran y deja en la lista las que no; cancelar las que quedan deja las pagadas "a devolver"; la excepción queda en los horarios y el sábado no se vende más.
- **Pruebas:** integración del cierre (excepción y bloqueo, franjas fuera de horario), del pase en bloque con lugar parcial (algunas entran y otras no), de la cancelación en bloque, de que una que falla no frena al resto, permisos, auditoría y avisos encolados; e2e a 768 px: cerrar un día con tres reservas y pasarlas.
- **Ayuda:** tema "Cerrar un día con reservas"; se actualiza "Feriados y días especiales" (qué pasa al cerrar un día que tiene reservas).

### RS13. Cierre

Revisión de seguridad **del código nuevo** (`14`, secciones 2.1, 3, 4, 5 y 9), con foco en: **concurrencia del aforo** (orden de bloqueo, nadie escribe `occupied` fuera de `capacity.ts`, retenidas vencidas); **pertenencia** en cada consulta y acción del portal y de `/reservar/listo/[code]` (un código de reserva no da acceso por sí solo); que la disponibilidad y los precios públicos no expongan reservas, nombres ni capacidad; **límites contra el abuso** (captcha, retenciones por cliente, intentos por IP y por cliente, tope de personas); que **todo precio y descuento** salga de `quoteCart` y `applyManualDiscounts` en el servidor; topes de descuento y autorización con PIN; `PAYMENT_PROVIDER=fake` imposible en producción y `handlePaymentUpdate` consultando al proveedor antes de actuar e idempotente; `authorize`, permiso y módulo en cada acción (con `bookings` apagado: rutas, acciones y tareas bloqueadas); notas internas y datos de salud fuera del tablero y de la web; el enlace de WhatsApp sin datos en la URL de la pantalla; **el libro de ventas que solo se agrega** (`APPEND_ONLY_TABLES` con ventas, líneas, descuentos y cobros, ningún `UPDATE` ni `DELETE` en el código, el usuario de la app sin permiso para hacerlo, cada corrección con su nota de crédito) y `NO_DELETE_TABLES` con las tablas de 4.1; fusión de fichas con las tablas nuevas (las ventas no se mueven). Recorrido de todas las pantallas nuevas a 360 px y 768 px, sumándolas a la prueba de "todas las pantallas sin desborde". **La suite completa la corre el usuario** al cerrar; durante la ejecución, cada paso corre las pruebas de lo que toca, más lint, tipos, formato y `db:check`. Registro del cierre en este documento, con los tiempos de cada paso.

**Documentos que se actualizan al cerrar** (o en el paso que corresponda): `09` (columnas físicas que difieran del modelo en 6 y 8.1; zonas sin edades (las edades van en el salto); reglas de aforo como lista ordenada; `confirmed` = lugar asegurado; 2.6 y 2.8 con el libro de ventas que solo se agrega y las notas de crédito internas; 7.b con la entrega de las medias en un registro del bloque A; `payment_intents` y `payments`; el saldo calculado), `14` (estado de la etapa 4; la sección 8 no cambia: las tablas de dinero ya no se modifican), `15` (permisos de la etapa 4 en la sección 7 y el primer permiso con valor), `17` (3.3, preguntas cargadas), `18` (2.1 resuelta con el diseño genérico; 2.4, 2.5, 2.6, 2.9 y 2.13 con el valor adoptado), `02` (5.d: la pieza en vivo construida), `docs/operacion/` (`PAYMENT_PROVIDER`; `APPEND_ONLY_TABLES` y `NO_DELETE_TABLES` en el alta de instancia), `00` (sección 3: la decisión del libro contable), `10` (la tarea 5.1 dentro de la etapa 4) y `CLAUDE.md` (estado).

> **Registro del cierre (2026-12-08).**
>
> - **Qué se entregó:** los trece pasos (RS1 a RS13) en `develop`, en local: zonas, reglas de aforo y franjas; ventas como libro contable (tarea 5.1); el motor de aforo; el tablero en vivo; la carga en recepción; los descuentos con tope y PIN; la reserva web con pago simulado; "Mis reservas" y la pausa de la venta web; cancelar y reprogramar; los avisos y "Avisar por WhatsApp"; y el cierre de un día con reservas. Migraciones `0033` a `0037` (RS10 a RS13 no necesitaron), los permisos de la sección 3.1 y los temas de ayuda y preguntas frecuentes de cada paso.
> - **Revisión de seguridad:** `etapa-4-revision-de-seguridad.md` (3 hallazgos corregidos; 6 riesgos aceptados o pendientes).
> - **Pruebas:** cada paso corrió las suyas más lint, tipos, formato y `db:check`. Al cerrar: las unitarias y estructurales, las de integración de reservas y las de punta a punta de reservas, la de humo y la del personal, en el proyecto de celular (36 de 36). **La suite completa no se corrió: la corre el usuario**; las de punta a punta de la etapa 4 no se corrieron en el proyecto de escritorio.
> - **Tiempos (calibración):** commits de RS1 (18:58) a RS9 (20:02) el 2026-12-05; la prueba de punta a punta pendiente de RS9 y RS10 a RS13 el 2026-12-08, desde las 18:03. Incluyen las esperas de compilación de las pruebas de punta a punta.
>
> **Lo que cambió respecto del plan al ejecutar (dentro de lo aprobado, salvo lo marcado "a confirmar"):**
>
> - **RS1:** "Zonas y aforo" quedó en la configuración del menú; componente nuevo `ZoneSwatch`.
> - **RS2:** la sección "Reservas" de la configuración está en **Datos y marca**; con reservas, una franja conserva su recambio; menú "Bloqueos".
> - **RS3:** la numeración usa un solo `INSERT … ON DUPLICATE KEY UPDATE` (la forma del plan se trababa).
> - **RS4:** se encontró y corrigió una **sobreventa en paralelo** (había que releer las franjas con bloqueo); `quoteCart` se le pasa al núcleo como dependencia; las medias no son ítems de la reserva.
> - **RS5:** el commit quedó **directo en `develop`**, sin su merge (no se reescribió la historia); las consultas del tablero exigen además la sede.
> - **RS6 y RS7:** `defineAction` suma `valueApproval` (autorización por tope); la autorización de un descuento en la carga se pide al confirmar.
> - **RS8:** sin captcha configurado, la reserva online solo se ofrece fuera de producción (**a confirmar**); la web reserva en la primera sede activa por nombre (**a confirmar** si hay más de una); las marcas de las preguntas frecuentes usan el mecanismo existente `{{…}}`.
> - **RS9:** menú "Venta web"; solo funciona en un puesto con PIN.
> - **RS10:** al recalcular, el motor de precios acepta lo ya vendido (un producto archivado no impide reprogramar); los ítems de una cancelada quedan `cancelled`; el cliente ve el motivo.
> - **RS11:** el aviso de cancelación sale solo si estaba confirmada; el QR va como enlace; el WhatsApp de un celular argentino se arma con 549 y pide `bookings.view`.
> - **RS12:** pasar o cancelar en bloque es repetible por el estado de cada reserva (sin claves de envío). Al pasar valen las reglas de reprogramar: una pagada a un día más caro queda "A cobrar" aunque el cierre sea del local. **Decidido por el usuario el 2026-12-08:** se cobra igual y el local puede bonificar la diferencia con un descuento manual, que desde ese día se permite en reservas con cobros hasta lo que falta cobrar (nunca genera una devolución; valen los topes por rol y el PIN).
> - **RS13:** además de los hallazgos de seguridad, se corrigió un desborde a 360 px en la carga en recepción con nombres largos, y la prueba del botón de reserva de las páginas, que había quedado vieja desde RS8.

## 6. Qué queda afuera de la etapa 4

- **Mercado Pago**, avisos de pago, seña y saldo, devoluciones reales, contracargos y conciliación: etapa 5 (lo "a devolver" queda a la vista en el saldo de cada reserva).
- **Notas de crédito fiscales** ante ARCA: bloque C. **Notas de crédito parciales** (acreditar una sola línea): cuando haga falta (devolver una línea, etapa 5).
- **Registro de la entrega de las medias** (quién y cuándo): bloque A, en su propia tabla (la línea de venta no se modifica).
- **Pagar la diferencia por la web** al reprogramar: etapa 5 (punto 4 de 2.3).
- **Cancelar desde el portal:** no se ofrece (2.4, punto 4).
- **Check-in**, saltadores anónimos con su firma, entrega de medias, aforo en vivo de quienes entraron y `completed`/`no_show`: bloque A.
- **Cobro presencial** de la reserva "a cobrar en el local": bloque B.
- **Paquetes de evento**, uso exclusivo de la zona y eventos con fecha propia: bloque E.
- **Reserva grupal de contingentes** y su enlace de firma: bloque F.
- **Tope total del local** y control de edad por documento en la entrada: no pedidos (punto 1 de 2.3); se suman si el cliente lo pide.
- **WhatsApp por API** y avisos automáticos por WhatsApp: después (trámite de Meta).
- **Reportes** de reservas y ocupación: etapa 5 (tarea 5.3).
- **Venta de mostrador** sin reserva (medias sueltas): bloque B.

## 7. Estimación

La de `10` para la etapa 4 (6 M, 2 L y 2 XL, ≈ 3,4 semanas) más la tarea **5.1 (L)**, que se adelanta (punto 2 de 2.3): ≈ **3,8 semanas** para la etapa 4 y ≈ **1,1** para la etapa 5. El total de la entrega 1 no cambia. Lo que entra de la tarea 5.2 (punto 3 de 2.4) y los componentes nuevos van en el margen.

## 8. Confirmado por el usuario (2026-12-05)

1. **Los nueve puntos de la sección 2.3**, preguntados uno por uno: los ocho primeros como se proponían; el noveno (**el dinero se registra como en un sistema contable**: nunca se borra ni se modifica, se corrige con un movimiento opuesto y una venta cancelada genera una nota de crédito), distinto de la propuesta.
2. **Cómo se baja el punto 9** (sección 4.4): ventas, líneas, descuentos y cobros solo se agregan; cancelar es una nota de crédito interna por el total, con numeración propia; reprogramar o descontar después es nota de crédito más venta nueva; el saldo se calcula; en la web la venta nace al aprobarse el pago y el intento de pago va aparte. **Las ventas no se mueven al fusionar fichas** (nota de RS3).
3. **Las propuestas A1 a A24** de la sección 2.2 y los **cuatro puntos de la sección 2.4** (con `confirmed` = lugar asegurado).
4. **El orden de la sección 3**, completo (RS1 a RS13).
5. **La estimación** de la sección 7: la etapa 4 suma la tarea 5.1 (≈ 3,8 semanas) y la etapa 5 queda en ≈ 1,1; el total no cambia. Lo que entra de la tarea 5.2 va en el margen.

Las decisiones de este plan se pasaron a los documentos que corresponden: el libro contable a `00` (3) y `09` (1, 2.6 y 7.b), los permisos a `15` (7), los valores iniciales y la pregunta del aforo a `18` (2.1, 2.4 a 2.6, 2.9 y 2.13), el plan y la tarea 5.1 a `10` (etapas 4 y 5) y el estado a `CLAUDE.md`.
