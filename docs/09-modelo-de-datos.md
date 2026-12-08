# Modelo de datos (etapa 2, primera versión)

> Estado: **borrador para revisar juntos**, actualizado con la revisión general del 2026-11-14. Es un modelo lógico (entidades, campos clave y relaciones), no el esquema Drizzle final. Todo lo que no está marcado como decidido es **propuesta de Claude**.
>
> Cubre **todo el proyecto**. Cada entidad lleva su etapa: **[E1]** entrega 1 (web y reservas), **[E2]** entrega 2 (gastronomía), **[Luego]** módulos posteriores. Las de E1 están más detalladas.

## 1. Convenciones (propuesta)

| Tema | Propuesta |
|---|---|
| Nombres | **Decidido:** tablas y columnas en **inglés, snake_case**, y **todo el código en inglés**; la interfaz, siempre en español. En este doc cada tabla lleva su nombre en español al lado. |
| Claves | **Decidido (2026-11-14): ULID como clave primaria en todas las tablas** (generable en el servidor o en el dispositivo, único y ordenado por fecha). Lo que ven el personal y los clientes son **códigos o números públicos** aparte: código de reserva, número de venta, número de comprobante, código de gift card, link de invitación. Ver `13-sin-internet.md`, sección 4. |
| Montos | `DECIMAL(12,2)`. Nunca `Float` (decidido). Los **costos unitarios** de stock usan `DECIMAL(16,6)`: el costo por gramo no entra en dos decimales. |
| Precios | Los precios de venta se guardan **con IVA incluido**, que es como se muestran en Argentina a consumidor final; el neto y el IVA se calculan al emitir el comprobante. A diferencia de Vendty (Colombia), la caja no suma el impuesto aparte. **Decidido.** |
| Cantidades de stock | `DECIMAL(14,3)` (permite gramos y mililitros). |
| Fechas | Se guardan en **UTC**; la zona horaria de cada sede está en su configuración (`America/Argentina/Buenos_Aires`). Las fechas de nacimiento son `DATE`, sin hora. |
| Fecha de negocio | Ventas, pagos, comprobantes y turnos de caja guardan además una **fecha local explícita** (`business_date`). Sin eso, una venta de las 22 hs cae en el día siguiente en UTC y los reportes "del día" no cierran. |
| Numeración | Los números que ven las personas (venta, comprobante interno, comprobante fiscal por punto de venta y tipo) salen de una tabla de secuencias con bloqueo de fila: correlativos y sin huecos. Los códigos públicos (reserva, gift card) son aleatorios, con alfabeto sin caracteres ambiguos. |
| Formato del ULID | `CHAR(26)` con juego de caracteres ASCII y comparación binaria. Los nombres y textos usan una comparación que ignora acentos, para que buscar "Perez" encuentre "Pérez". |
| Auditoría | **Decidido (2026-11-14): toda tabla lleva, como mínimo, `created_at`, `updated_at`, `created_by` y `updated_by`.** Una auditoría más profunda queda para más adelante. Precisiones de Claude: quién actuó se guarda como el identificador de la persona del personal o del usuario (cliente o superadmin), y queda vacío cuando lo hizo el sistema (una tarea, un aviso de pago); las cuatro columnas las completa la capa de datos, no cada pantalla; quedan afuera solo las tablas técnicas (cola de tareas, contadores, sesiones) y las que maneja la librería de ingreso. Las **acciones sensibles** van además a `audit_log`, que **se mantiene desde la etapa 0** (confirmado el 2026-11-14), acotado a lo que las cuatro columnas no cubren: cambios de permisos y de roles, autorizaciones con PIN, configuración y, más adelante, anulaciones, descuentos y devoluciones. |
| Borrado | Catálogos y configuraciones: **archivado** (`archived_at`), no borrado. **Registros de dinero (ventas, pagos, comprobantes, movimientos de caja y de stock): nunca se borran ni se editan; se corrigen con un movimiento igual y opuesto, como en un sistema contable** (decidido: un único registro de ventas; y el 2026-12-05: si una venta se cancela se genera una **nota de crédito**, nunca se toca la venta; `etapas/etapa-4-reservas-y-aforo.md`, punto 9 de 2.3 y sección 4.4). El usuario de base de la app **solo puede leer y agregar** en esas tablas y en la auditoría (ver `14`). Lo que cambia de estado sin ser dinero (la reserva, el intento de pago) va aparte; el estado de una venta (a cobrar, pagada, a devolver) se calcula con sus documentos y sus cobros. **Evidencia legal** (versiones de textos legales, firmas, a quiénes cubren y opt-in de marketing): **no se borra**, pero sí se modifica (la tarea del PDF y la fusión de fichas la tocan); lo firmado lo protege su huella (aprobado el 2026-12-02, `etapas/etapa-2-clientes-y-consentimientos.md`, K15). |
| Sede | Toda tabla operativa lleva `location_id`, aunque hoy haya una sola sede (decidido). |
| Esquema único | Las tablas de todos los módulos existen en todas las instancias; un módulo apagado no se ve (decidido). |

## 2. Decisiones transversales del modelo

**2.1. Cinco registros separados para la operación y la plata.** Es la decisión más importante del modelo:

```
RESERVA (booking)        → quién viene, cuándo y a qué zona         (operación)
   │
VENTA (sale)             → qué se vendió y a qué precio             (comercial)
   │
PAGO (payment)           → cuánto se cobró y con qué medio          (cobro)
   │
COMPROBANTE (receipt)    → factura con CAE o comprobante interno    (fiscal)
   │
MOVIMIENTO DE CAJA       → qué entró o salió de qué caja y turno    (caja)
```

Así una reserva puede tener seña y saldo (dos pagos), una mesa se puede dividir en varios cobros con comprobantes distintos, y una cortesía puede existir como venta sin pago ni movimiento de caja.

**2.2. Todo cobro termina con un comprobante, fiscal o interno.** Con esa regla, los tres totales salen solos: **cobrado** (pagos aprobados), **facturado** (comprobantes fiscales) y **sin factura** (comprobantes internos vigentes).
- El comprobante se ata **a los pagos que documenta** (`receipt_payments`), no solo a la venta: con seña y saldo hay dos cobros y, en principio, dos comprobantes (a confirmar con el contador).
- **Qué medios de pago permiten comprobante interno es configuración de negocio.** Decidido por el usuario (pedido explícito del cliente): **efectivo y débito**. El resto exige comprobante fiscal. Ver `04`, sección 1.
- Un comprobante interno que después se factura queda **reemplazado**, para no contarlo dos veces.

**2.3. Fotos del momento.** Cada línea de venta guarda el nombre, el precio de lista, el descuento, la alícuota de IVA y la unidad de negocio **tal como eran al vender**. Si mañana cambia el precio, la historia no cambia.

**2.4. Aforo con franjas materializadas.** Ver sección 6.

**2.5. Idempotencia en pagos online.** Cada aviso (webhook) de Mercado Pago se registra con su identificador único; si llega dos veces, se procesa una sola vez. Además se valida la firma del aviso y se consulta el pago a la API antes de actuar (ver `14`, sección 5).

**2.6. Cuándo se puede modificar una venta.** "El dinero no se edita" no significa que una cuenta no pueda crecer:
- **Actualizado el 2026-12-05 (decidido por el usuario, etapa 4, punto 9 de 2.3):** una venta registrada **no se modifica nunca**, ni sus líneas: lo que cambia se corrige con una **nota de crédito** (interna en el registro de ventas; fiscal ante ARCA cuando había comprobante) y, si corresponde, una venta nueva. En la etapa 4: cancelar = nota de crédito por el total; reprogramar o descontar después = nota de crédito más venta nueva. Una reserva web retenida todavía no es una venta (la venta nace al aprobarse el pago).
- Una cuenta que todavía crece (cuenta de mesa, evento en curso) se define en la entrega 2 y el bloque E con la misma regla: o es un pedido que se convierte en venta al cerrar, o cada agregado es una venta y cada anulación, una nota de crédito.
- Una línea **enviada a producción o cobrada** no se edita: se compensa con una nota de crédito.
- Una venta **cobrada del todo** queda cerrada. Lo que se sume después (una persona más en la reserva, extras del cumpleaños) es **otra venta** de la misma reserva.

**2.7. Medios de pago que no son ingreso.** El canje de una gift card por monto, de puntos o de un pase es un **medio de pago** (`gift_card`, y más adelante `loyalty_points`) que cancela la venta sin generar ingreso ni movimiento de caja: el ingreso ya se registró cuando se vendió la gift card.

**2.8. Transacciones y operaciones que se cortan a la mitad** (propuesta de Claude a pedido del usuario, **confirmada por el usuario el 2026-11-14**).

Había reglas sueltas para casos puntuales (aforo, avisos de pago, emisión en ARCA, auditoría). Esta sección las junta en una regla general.

1. **Todo o nada.** Toda operación que escribe más de una cosa es **una sola transacción** de base. Una reserva crea la reserva, sus ítems, la ocupación de las franjas, los participantes, la venta, sus líneas y la auditoría: si algo falla en el medio, **no queda nada**.
2. **Un servicio externo nunca va adentro de una transacción.** Mercado Pago, ARCA, PrintNode, el email y el almacenamiento no se pueden deshacer. Con ellos se trabaja en tres pasos: **(a)** guardar la intención con estado pendiente, **(b)** llamar al servicio con una referencia propia, **(c)** guardar el resultado. Si se corta entre (b) y (c), una tarea **le pregunta al servicio qué pasó** con esa referencia; nunca repite a ciegas.
3. **Lo que puede llegar dos veces se procesa una sola.** Avisos de pago, reintentos de tareas y el doble toque en "Pagar" o "Confirmar": cada envío de un formulario sensible lleva una clave única (`idempotency_keys`) y el segundo intento devuelve el resultado del primero.
4. **Los efectos secundarios se encolan en la misma transacción.** El email, la impresión o la tarea posterior se guardan en la cola junto con el cambio: salen solo si el cambio quedó guardado, y si quedó guardado, salen seguro.
5. **Bloqueo donde dos personas pueden pisarse:** franjas (ya previsto), numeración, saldo de una gift card, turno de caja, salón de un evento. Siempre en el mismo orden; si la base detecta un bloqueo cruzado, la transacción **se reintenta sola** (por eso adentro no puede haber llamadas a servicios).
6. **El dinero no se corrige: se compensa.** Un error ya guardado se arregla con una anulación, una nota de crédito o una devolución, nunca editando.

**Qué pasa en cada caso:**

| Si falla… | Qué queda |
|---|---|
| Una reserva a mitad de la carga | Nada: ni reserva ni lugares ocupados |
| El cliente abandona el pago o se le corta | La reserva queda retenida 15 minutos; una tarea la vence y libera los lugares |
| Mercado Pago cobra pero nuestro servidor no se entera | Mercado Pago repite el aviso; además, la conciliación diaria lo detecta. Si la franja sigue libre se confirma; si ya se vendió, se devuelve la plata y se avisa |
| El aviso de pago llega dos veces | Se procesa una sola vez |
| Doble toque en "Cobrar" en recepción | Un solo cobro |
| Un cobro en caja a mitad de camino | Nada: pago, movimiento de caja y comprobante interno van en la misma transacción |
| **ARCA no responde al facturar** | La venta y el cobro **ya están guardados y no se pierden**. El comprobante queda pendiente y se emite solo cuando ARCA vuelve |
| **ARCA autoriza pero se corta antes de guardar el CAE** | Antes de reintentar se consulta el último comprobante autorizado: se recupera el CAE y **no se factura dos veces** |
| ARCA rechaza el comprobante | Queda rechazado con su motivo y una alerta para corregir el dato; el cobro sigue en pie |
| Una devolución a mitad de camino | Queda pendiente y se confirma contra Mercado Pago |
| Dos canjes a la vez de la misma gift card | El segundo espera al primero y ve el saldo ya descontado |
| La impresión | No frena la venta; se reintenta sin imprimir dos veces |
| Una importación a mitad del archivo | Se guarda por tandas; el informe dice hasta dónde llegó y volver a correrla no duplica |
| El cierre de un cumpleaños | Nada a medias: consumo real, stock y saldo van juntos |
| La fusión de dos fichas de cliente | Nada a medias |

**Límite a conocer:** en MySQL los cambios de estructura (una migración) **no se pueden deshacer** con una transacción. Por eso las migraciones son compatibles hacia atrás y se hace una copia antes de desplegarlas (`14`, sección 8).

**Cómo se verifica:** cada operación de este tipo lleva una prueba que **la corta a propósito** en el medio y comprueba que no quedó nada a medias; y, con los servicios externos, una prueba donde el servicio responde bien pero nuestro guardado falla.

## 3. Diagrama general

```mermaid
erDiagram
    CUSTOMER ||--o{ CUSTOMER_PARTICIPANT : "es responsable de"
    PARTICIPANT ||--o{ CUSTOMER_PARTICIPANT : ""
    CUSTOMER ||--o{ CONSENT_SIGNATURE : firma
    CONSENT_SIGNATURE ||--|{ CONSENT_SIGNATURE_PARTICIPANT : cubre
    PARTICIPANT ||--o{ CONSENT_SIGNATURE_PARTICIPANT : ""
    LEGAL_DOCUMENT_VERSION ||--o{ CONSENT_SIGNATURE : "versión firmada"

    CUSTOMER ||--o{ BOOKING : reserva
    BOOKING ||--|{ BOOKING_ITEM : contiene
    BOOKING_ITEM ||--|{ BOOKING_SLOT_ALLOCATION : ocupa
    TIME_SLOT ||--o{ BOOKING_SLOT_ALLOCATION : ""
    BOOKING ||--o{ BOOKING_PARTICIPANT : "quién salta"

    BOOKING ||--o{ SALE : "se cobra en"
    SALE ||--|{ SALE_ITEM : contiene
    SALE ||--o{ SALE_BILL : "se divide en"
    SALE ||--o{ PAYMENT : "se paga con"
    SALE ||--o{ RECEIPT : "se documenta con"
    PAYMENT }o--o{ RECEIPT : "documentado por"
    PAYMENT }o--o| CASH_SESSION : "entra en"
    CASH_SESSION ||--o{ CASH_MOVEMENT : registra
    SALE_ITEM ||--o{ STOCK_MOVEMENT : "descuenta"
```

---

## 4. Núcleo: plataforma, sedes y usuarios

### 4.1. Configuración y plataforma [E1]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `settings` (configuración) | Configuración tipada, en dos niveles (decidido) | `scope` (`platform` = nuestra, `business` = del cliente), `key`, `value` (JSON validado contra el esquema de esa clave, definido en código), `updated_by`, `updated_at` |
| `locations` (sedes) | Locales del cliente | nombre, dirección, teléfono, zona horaria, coordenadas, activa |
| `business_hours` (horarios) | Horario habitual por día | `location_id`, día de la semana, apertura, cierre |
| `holidays` (feriados) | **Registro de feriados**, como en conmomet (decidido). Vale para toda la instalación. Se hace una carga inicial y se edita desde la administración | fecha (única), nombre |
| `calendar_exceptions` (excepciones) | Horario de un día puntual: cierres y horarios especiales | `location_id`, fecha, tipo (`closed`, `special_hours`), horario especial, descripción |
| `audit_log` (auditoría) | Acciones sensibles | actor, acción, entidad, `entity_id`, antes y después (JSON), motivo, fecha |
| `import_jobs` (importaciones) | Importaciones masivas: contingentes, clientes de Neftis, productos | tipo, archivo (en almacenamiento **privado**, se borra al terminar), estado, filas totales/correctas/con error, informe de errores (JSON, sin filas completas), entidad relacionada, `created_by` |
| `number_sequences` (secuencias) | Numeración correlativa | `scope` (venta, comprobante interno, punto de venta + tipo de comprobante), último número |
| `jobs` (tareas en segundo plano) | Cola de tareas sobre la misma MySQL, sin Redis | tipo, datos (JSON), estado, intentos, ejecutar desde, error. Vence retenciones, genera franjas, manda emails, reintenta ARCA, concilia Mercado Pago |
| `notifications_log` (notificaciones enviadas) | Todo email o mensaje que sale del sistema | destinatario, canal, plantilla, entidad relacionada, estado, error, fecha. Estaba en "Luego": se adelanta porque la entrega 1 ya manda confirmaciones y recordatorios |

**Horarios y días de apertura (decidido por el usuario, 2026-11-14): todo configurable desde el admin.**
- `business_hours` define la semana habitual, día por día. Un día sin horario es un día **cerrado** (por ejemplo, los lunes).
- `calendar_exceptions` cambia una **fecha puntual** y siempre le gana a la semana habitual: un sábado que cierra por mantenimiento se carga como `closed`; un día con horario distinto, como `special_hours`.
- Los **feriados** viven en su propio registro (`holidays`), porque se mueven o aparecen nuevos. Que un día sea feriado no cambia su horario por sí solo: lo usan los precios.
- **Un feriado puede tener su propio horario** (decidido): es un feriado más una excepción `special_hours` en esa fecha. Un lunes feriado que abre se ve así; sin horario especial, ese lunes queda cerrado como cualquier lunes.
- Las franjas se generan a partir de esto. Si se cierra un día que ya tiene reservas, el sistema lo avisa y ofrece reprogramar o devolver (ver sección 6.2).

Ejemplos de claves de `settings`:
- `platform`: módulos habilitados, tema visual, límites, funcionalidades opcionales.
- `business`: nombre comercial, logos, colores, redes, WhatsApp, reglas de seña, minutos de reserva retenida sin pagar, puntos por consumo, textos generales.

### 4.2. Usuarios del personal, roles y permisos [E1]

| Tabla | Qué es | Campos clave |
|---|---|---|
> Revisado el 2026-11-14 tomando como referencia conmomet. **Propuesta de Claude, confirmada por el usuario el 2026-11-14.** Detalle y fundamentos en `15-roles-y-permisos.md`; reglas de acceso en `14-seguridad-y-datos-personales.md`.

| Tabla | Qué es | Campos clave |
|---|---|---|
| `users` + tablas de Better Auth | Identidad para iniciar sesión. Los clientes entran con **Google** o con email y contraseña (decidido) | email, email verificado, nombre, `is_superadmin` (nosotros), segundo factor, estado |
| `staff_members` (personal) | Persona que trabaja en el local. Se crea **solo por invitación**; una cuenta de cliente nunca da acceso interno | `user_id` (opcional), nombre, **`role_id`** (un rol), **PIN** (hash), intentos fallidos y bloqueo, activo |
| `roles` (roles) | Admin, encargado, recepción, editor de contenidos; en la entrega 2: caja, mozo, cocina | **`key`** (inmutable), `name` (editable), descripción, **`level`** (jerarquía de 1 a 100), **`is_system`** |
| `role_permissions` | Permisos de cada rol | `role_id`, `permission` (código del catálogo definido en la app), **`value`** (para permisos con tope) |
| `staff_permission_grants` (permisos extra) | Permisos puntuales de una persona, además de su rol. **Solo suman** | `staff_member_id`, `permission`, `value`, motivo, `granted_by`. **No vencen** (decidido) |
| `staff_member_locations` | Sedes de cada persona | `staff_member_id`, `location_id` |
| `enrolled_devices` (dispositivos enrolados) | Tablets y PC autorizadas para operar con PIN | `location_id`, nombre, credencial (hash), enrolado por, último uso, revocado |

- Los **permisos** se definen en código (por tarea, no por tabla); los **roles** se arman en la base y el admin los puede ajustar dentro de su jerarquía.
- **Permiso efectivo = rol + permisos extra.** Los topes de descuento (nota 8 de `07`) son un permiso con valor; si hay más de uno, vale el mayor.
- El **PIN solo funciona en un dispositivo enrolado**; no es un inicio de sesión por sí mismo.
- Las acciones sensibles admiten **autorización en el momento**: otra persona con el permiso ingresa su PIN, y la auditoría guarda a las dos.

**Tablas técnicas que suma el plan de la etapa 0** (`etapas/etapa-0-base.md`, propuesta de Claude):

| Tabla | Qué es |
|---|---|
| `staff_sessions` | Sesiones del personal, separadas de las del cliente: con contraseña o con PIN en un dispositivo enrolado |
| `action_approvals` | Aprobaciones de un solo uso de la autorización en el momento |
| `permission_defaults_applied` | Qué permisos del catálogo ya se asignaron por defecto, para hacerlo una sola vez |
| `rate_limit_counters` | Contadores del límite de pedidos (sin Redis) |
| `idempotency_keys` | Clave única de cada envío de un formulario sensible, para que un doble toque no se procese dos veces (sección 2.8) |
| `service_heartbeats` | Última señal de vida del worker, para el control de salud |

---

## 5. Núcleo: clientes, participantes y consentimientos

### 5.1. Clientes y participantes [E1]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `customers` (clientes / responsables) | Adulto responsable; puede o no tener cuenta web | nombre, apellido, tipo y número de documento, email y teléfono (más una copia **normalizada** de cada uno, para buscar y detectar duplicados), fecha de nacimiento, `user_id` (si tiene cuenta), origen (`web`, `reception`, `import`, `neftis_migration`), **saldo de puntos importado** (de Neftis, hasta que exista el módulo de fidelización), `merged_into_id` (si se fusionó con otra ficha), notas |
| `customer_link_requests` (vínculos de cuenta) | Pedido de vincular una cuenta nueva con una ficha existente por DNI (decidido: los clientes migrados vuelven a crear su usuario y lo vinculan) | `user_id`, `customer_id` encontrado, método (`email_match`, `email_code`, `reception`), estado (`pending`, `verified`, `rejected`, `expired`), aprobado por, fechas. Reglas en `14`, sección 2.2 |
| `marketing_consents` (opt-in de marketing) | Historial de aceptaciones y bajas, como prueba | `customer_id`, canal (`email`, `whatsapp`), aceptó o dio de baja, texto mostrado, origen, fecha |
| `participants` (participantes / saltadores) | Persona que usa el servicio (niño o adulto) | nombre, apellido, **fecha de nacimiento**, documento (opcional), notas |
| `customer_participants` | Quién es responsable de quién | `customer_id`, `participant_id`, relación (`parent`, `guardian`, `self`, `other`). Un chico puede tener dos responsables; un adulto que salta es su propio participante (`self`) |
| `organizations` (instituciones) | Escuelas, empresas, grupos | nombre, CUIT, contacto, `responsible_customer_id` |
| `billing_profiles` (datos de facturación) | Para factura A (o B con datos) | `customer_id` u `organization_id`, CUIT, razón social, condición frente al IVA, domicilio fiscal |

- El núcleo habla de **participantes** y no de "saltadores", para que sirva a otros rubros.
- Las **fechas de nacimiento** de los participantes alimentan los cumpleaños y las campañas, siempre que el responsable haya dado opt-in.
- **Contingentes:** los chicos importados quedan como participantes con la institución y su responsable, y **sin opt-in de marketing** (ver `07`, nota 9).
- **Duplicados:** entre recepción, web e importación van a aparecer. Hay una función de **fusionar fichas** (con permiso y auditoría): la ficha que se descarta queda apuntando a la que sobrevive, y sus reservas, ventas y firmas pasan a esa.
- **Web pública:** no se autocompleta ni se muestra ninguna ficha sin sesión verificada (ver `14`, sección 4).
- Las **notas** pueden contener datos de salud: se muestran solo a quien las necesita en el ingreso.

### 5.2. Documentos legales y consentimientos versionados [E1]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `legal_documents` (documentos legales) | Cada tipo de texto legal | código (`jump_waiver`, `group_waiver`, `web_terms`, `privacy`), nombre, requiere firma, **vigencia en días** (opcional) |
| `legal_document_versions` (versiones) | Cada versión publicada (decidido: versionado) | `document_id`, número de versión, contenido, estado (`draft`, `published`, `retired`), **`requires_resign`**, `published_at`, `published_by` |
| `consent_signatures` (firmas) | Una firma de una versión | `version_id`, `customer_id` (quien firma), copia del nombre y documento del firmante, `organization_id` (contingentes), **`booking_id`** (si la firma vale solo para esa reserva: contingentes y saltadores anónimos), **cantidad de saltadores sin identificar**, canal (`web`, `checkin_tablet`, `group_link`), firma (imagen en almacenamiento **privado**), **PDF del texto firmado**, copia enviada por email (sí/no, fecha), IP, navegador, **hash** del contenido y los datos firmados, `signed_at`, `expires_at` |
| `consent_signature_participants` | A quiénes cubre esa firma | `signature_id`, `participant_id` |

**Cómo se decide si un participante está cubierto:**
1. Se busca la última versión publicada **marcada con `requires_resign`**: esa es la versión mínima aceptable.
2. El participante está cubierto si tiene una firma de esa versión **o de una posterior**, y no está vencida.
3. Si se publica una versión con `requires_resign = false` (una corrección de tipeo), las firmas anteriores siguen valiendo.

Una sola firma puede cubrir a **varios participantes**: los hijos de una familia, o los 70 chicos de un contingente firmados por su responsable (decidido).

Precisiones de la revisión del 2026-11-14:
- La cobertura se evalúa **por tipo de documento**: una firma del texto de contingentes no cubre una visita familiar.
- Una **firma grupal o de saltadores anónimos vale solo para su reserva** (`booking_id`); no cubre visitas futuras.
- Los saltadores anónimos no tienen fila en `consent_signature_participants`: la firma guarda la **cantidad**.
- Al firmar se genera el PDF y se le manda una copia al firmante (evidencia fuera de nuestra base).

Precisiones del plan de la etapa 2 (aprobado el 2026-12-02; esquema físico en `etapas/etapa-2-clientes-y-consentimientos.md`, secciones 4 y 5):
- Los **cuatro tipos de documento son fijos** y los crea una migración; el cliente edita nombre, texto y vigencia, no crea tipos. El deslinde para saltar vence a los **365 días** por defecto (valor inicial de `18`, 6.1).
- **Una sola versión en borrador** por documento; la primera versión siempre exige firmar; una versión publicada no se edita.
- Los términos y la privacidad **se aceptan** (sin imagen): la aceptación se guarda como una firma sin imagen ni PDF.
- La imagen de la firma se guarda en la base dentro de la transacción y una tarea la pasa al almacenamiento privado junto con el PDF.
- Sin servicio de email, el PDF se **descarga** desde la cuenta del cliente y desde su ficha.
- La firma grupal y la de saltadores anónimos se construyen con su reserva (bloques F y A); `booking_id` recibe su clave foránea en la etapa 4.

**Ejecutado (2026-12-02):** migraciones `0020` (clientes, participantes y familias), `0021` (instituciones y facturación, con una restricción `CHECK` de un solo dueño), `0022` y `0023` (textos legales y sus cuatro tipos fijos), `0024` (firmas), `0025` (opt-in de marketing) y `0026` (pedidos de vínculo de cuenta). Las columnas son las del plan de la etapa 2; dos claves foráneas de las firmas tienen nombre propio porque las automáticas superaban el largo que acepta MySQL. **Para las etapas siguientes:** toda tabla nueva que apunte a un cliente o a un participante (reservas, ventas) se suma a la lista de la fusión (`src/core/customers/merge.ts`); una prueba estructural lo exige.

---

## 6. Módulo Parque: zonas, aforo y reservas [E1]

Es la pieza más delicada de la entrega 1.

### 6.1. Zonas y productos de salto

| Tabla | Qué es | Campos clave |
|---|---|---|
| `zones` (zonas) | Áreas con aforo propio | `location_id`, nombre (Área principal, Kids Zone), **capacidad simultánea**, edad mínima y máxima, activa |
| `jump_products` (configuración de salto) | Extensión de un producto de tipo servicio por tiempo | `product_id`, `zone_id`, **cantidad de franjas** (1 hora, 2 o 3 horas para packs y cumpleaños), **personas por unidad** (1; o 5 para un Family Pack), requiere consentimiento, minutos de llegada anticipada, edades permitidas, **fechas y horarios en que se vende** (opcional: para un evento con fecha propia, como una fiesta de Halloween), **uso exclusivo** de la zona (opcional: ese día no se vende el salto común en esas franjas) |

### 6.2. Franjas y aforo

**Propuesta: franjas materializadas.** Un proceso genera por adelantado (por ejemplo, 60 días) una fila por zona y por franja, a partir de plantillas:

| Tabla | Qué es | Campos clave |
|---|---|---|
| `slot_templates` (plantillas) | Cómo se arman las franjas | `zone_id`, días de la semana, hora desde/hasta, **duración de la franja** (60 min), **tiempo útil** (50 min) y **margen** (10 min), capacidad |
| `time_slots` (franjas) | Una franja concreta | `zone_id`, inicio, fin, capacidad, **ocupado**, bloqueado |
| `slot_blocks` (bloqueos) | Reducciones o cierres puntuales | `zone_id`, desde, hasta, capacidad que se resta (o cierre total), motivo (evento privado, mantenimiento) |
| `booking_slot_allocations` | Cuánto ocupa cada reserva de cada franja | `booking_item_id`, `time_slot_id`, cantidad de personas |

**Cómo funciona:**
- **Franjas de una hora, en punto** (decidido por el usuario): **50 minutos de salto y 10 de recambio**. El recambio es **configurable** por instalación y por plantilla (5, 10, 15 minutos…). No hay productos de media hora.
- Un pack de 2 horas ocupa **dos franjas seguidas**. La disponibilidad es el mínimo libre entre las franjas que abarca.
- Para que dos personas no se queden con el último lugar al mismo tiempo, al reservar se **bloquean las filas de esas franjas** dentro de la transacción (`SELECT … FOR UPDATE`) y recién ahí se descuenta.
- Las franjas materializadas permiten **bloquear, cambiar capacidad o ver la ocupación** de un vistazo, que es justo lo que pide la grilla visual de los principios de UX.

**Reglas del motor (revisión del 2026-11-14):**
- Una sola franja por zona e inicio (clave única), para que generar dos veces no duplique.
- Las franjas se bloquean **siempre en el mismo orden** (por inicio) y la operación se reintenta si la base detecta un bloqueo cruzado.
- Una retención vencida **deja de contar al consultar la disponibilidad**, sin esperar a la tarea que la limpia.
- El horizonte de generación es **configurable**; los cumpleaños se reservan a más de 60 días, así que el horizonte por defecto se define con el cliente.
- Bajar la capacidad de una plantilla no toca franjas con reservas; el sistema avisa si alguna queda excedida.
- **Cierre de un día con reservas:** lista las reservas afectadas, avisa a los clientes y permite reprogramar o devolver en bloque.
- **Límites contra el abuso de retenciones** (por IP y por cliente, tope de personas, captcha): ver `14`, sección 9.
- Se revisa periódicamente que el contador `ocupado` coincida con la suma de asignaciones.

- **Llegada** (decidido por el usuario): la hora de salto **arranca en punto** aunque la familia llegue tarde; la familia tiene que estar **15 minutos antes** (configurable: `jump_products` guarda los minutos de llegada anticipada, y la web y la confirmación lo avisan).

### 6.2.a. Cómo quedó en la base (etapa 4, 2026-12-08)

Donde difiere de lo de arriba, manda esto:

| Tabla | Columnas |
|---|---|
| `zones` | `location_id`, `name`, `capacity`, `turnover_minutes`, `color`, `position`, `archived_at`. **Sin edades:** las edades van en el salto |
| `slot_templates` (reglas de aforo) | Una **lista ordenada** por zona (la primera que vale, gana): `weekdays`, `time_from`, `time_to`, `date_from`, `date_to`, `holiday_mode`, `capacity`, `turnover_minutes`, `position`. Las franjas salen de los **horarios del local**; la regla solo cambia capacidad o recambio |
| `jump_products` | `product_id` (única), `zone_id`, `slot_count`, `persons_per_unit`, `requires_consent`, `arrival_minutes`, `min_age`, `max_age`. Sin fechas de venta ni uso exclusivo (bloque E) |
| `time_slots` | `location_id`, `zone_id`, `business_date`, `starts_at`, `ends_at`, `turnover_minutes`, `capacity`, `blocked_seats`, `occupied`, `outside_hours`. Única por zona e inicio; **solo `src/core/bookings/capacity.ts` escribe `occupied`** |
| `slot_blocks` | `location_id`, `zone_id` (vacía: todas), `date_from`, `date_to`, `time_from`, `time_to`, `seats` (vacío: cierre), `reason`, `archived_at` |
| `bookings` | `code`, `location_id`, `customer_id`, `organization_id`, `channel`, `status`, `held_until`, `starts_at`, `business_date`, `persons`, `quote_snapshot`, `notes`, `cancelled_at`, `cancel_reason`, `expired_at`, `reprogram_count`, `customer_reprogram_count` |
| `booking_items` | `booking_id`, `product_id`, `zone_id`, `starts_at`, `ends_at`, `slot_count`, `persons`, `status`. Sin `sale_item_id` (la venta puede cambiar; se busca por la reserva). Los adicionales (medias) no son ítems: viven en la venta |
| `booking_participants` | `booking_id`, `participant_id`. El check-in, la pulsera y los anónimos llegan con el bloque A |
| `payment_intents` | El intento de pago web: `booking_id`, `amount`, `provider`, `status`, `provider_payment_id`, `checkout_url`, `expires_at`. Cambia de estado y **no es dinero** |
| `payments` | Cobros, **solo se agregan**: `sale_id`, `booking_id`, `payment_intent_id`, `amount`, `is_deposit`, `method`, `provider`, `provider_payment_id`, `business_date`, `paid_at`. Sin estado: uno equivocado se compensa con otro opuesto |

**El saldo no se guarda:** es la suma de los documentos de la reserva (las notas de crédito restan) menos la de sus cobros ("A cobrar", "Pagada", "A devolver" o "Sin cargo"). `confirmed` significa **lugar asegurado**, esté pagada o no. En la sección 8.2, de `payments` existen por ahora solo las columnas de arriba; los avisos de Mercado Pago, las devoluciones y la conciliación son de la etapa 5.

### 6.2.b. Tablero visual de franjas y aforo (decidido por el usuario: tiene que ser bueno y visual)

No requiere tablas nuevas: sale de `time_slots`, `booking_slot_allocations` y `booking_participants`. Propuesta de contenido, a bajar a diseño con las capturas de referencia del usuario (`design-references/`):
- **Grilla por día** con las franjas de cada zona: barra de ocupación por franja (reservado / capacidad) y **colores con significado** (libre, casi lleno, completo, bloqueado).
- En cada franja: cuántos reservaron, cuántos ya hicieron check-in y cuántos faltan; al tocarla, la lista de reservas con acceso directo al check-in.
- **Vista de semana** para ver de un vistazo los días cargados; **vista "ahora"** con el aforo en vivo de la franja en curso y la próxima.
- Bloqueos y eventos privados marcados en la grilla.
- Pensado primero para tablet y celular (mobile first), porque se usa en recepción.

### 6.3. Reservas

| Tabla | Qué es | Campos clave |
|---|---|---|
| `bookings` (reservas) | La reserva como hecho operativo. Sus ventas apuntan a ella (`sales.booking_id`): puede tener **más de una** | **código público**, `location_id`, `customer_id` (responsable), `organization_id` (contingente), estado, canal (`web`, `reception`, `phone`, `import`), **retenida hasta** (para reservas web sin pagar), notas, `created_by` |
| `booking_items` (ítems de la reserva) | Cada turno reservado | `booking_id`, `product_id`, `zone_id`, inicio, fin, cantidad de personas, `sale_item_id` |
| `booking_participants` (quién salta) | Cada participante identificado | `booking_id`, `booking_item_id`, `participant_id`, firma usada (`signature_id`), **hora de check-in**, pulsera o color, estado |

**Estados de una reserva:** `pending_payment` (retenida, con vencimiento) → `confirmed` (**lugar asegurado**; si está pagada lo dice el saldo de la reserva: aprobado el 2026-12-05, `etapas/etapa-4-reservas-y-aforo.md`, punto 2 de 2.4) → `checked_in` → `completed`. Salidas posibles: `cancelled`, `expired` (no pagó a tiempo: se liberan las franjas) y `no_show`.

- Se puede reservar **sin nombrar a cada participante** (por ejemplo, "5 personas") hasta el check-in (decidido).
- **Saltador sin datos ("consumidor final")** (decidido: el cliente lo usa hoy para saltear la carga): `booking_participants` admite participantes **anónimos** (`participant_id` vacío y marca `anonymous`). Lo ideal sigue siendo que cada uno cargue sus datos, así que la interfaz lo ofrece como atajo, no como camino principal.
- **A confirmar con el cliente:** cómo queda cubierto por el consentimiento un saltador anónimo. Propuesta: el adulto que paga firma una vez por "N saltadores sin identificar". Una firma que no identifica al menor puede proteger menos legalmente: lo decide el cliente.
- **Los datos se cargan una sola vez** (decidido): la reserva y la venta comparten el mismo `customer_id`, así que al sumar packs no se vuelven a pedir datos; y un cliente que vuelve se busca por documento, teléfono o email y **se autocompleta**, con sus participantes ya cargados.
- Una reserva web sin pagar se **retiene 15 minutos** (decidido; configurable) y después se liberan las franjas.
- **Aforo en vivo:** participantes con check-in cuyo turno está en curso.
- **Contingentes:** un `import_job` crea los participantes y la reserva en un solo paso (ver `07`, nota 9).

### 6.4. Precios y promociones (núcleo, usado por el parque)

| Tabla | Qué es | Campos clave |
|---|---|---|
| `price_rules` (reglas de precio) | Precio por día, franja o feriado, y por **modalidad** | `product_id`, **`location_id`** (opcional: vacío vale para todas las sedes; decidido el 2026-12-05), **`product_variant_id`** (opcional: la modalidad, por ejemplo sala abierta o sala cerrada), días de la semana, horario, rango de fechas, aplica en feriados, precio |
| `promotions` (promociones) | 2x1, 3x2, Family Pack, porcentaje, monto | tipo (`percent`, `amount`, `n_for_m`, `fixed_price`), valores, productos alcanzados, **para qué franjas vale** (días, horario y fechas de la visita, excluye feriados), **cuándo se puede comprar** (fechas de venta), canal (`web`, `pos`), **sede** (opcional: vacía vale para todas; decidido el 2026-12-05), automática o con cupón (en la entrega 1, **solo automáticas**), **combinable** con otras (sí/no) y prioridad, activa |
| `promotion_products` [E1] | Productos de una promoción (etapa 3, R18) | `promotion_id`, `product_id`; se eligen uno por uno (o "todos los de una categoría" en ese momento) y valen para todas sus variantes |
| `coupons` (cupones) [Luego] | Códigos de descuento o vouchers personales | código, `promotion_id`, usos máximos, usos por cliente, vigencia, `customer_id` (si es personal) |

**Dos ventanas distintas** (corrección del 2026-11-14): un "2x1 hasta las 15 hs" depende de **la franja en la que se salta**, no de la hora en que se compra. Quien compra el martes a la noche para el miércoles a las 11 tiene la promo; quien compra a las 10 para las 17, no. La promo se evalúa contra el inicio de cada ítem de la reserva; aparte, puede tener un período en el que está a la venta.

- Si aplican varias promos y no son combinables, gana la de más arriba en la lista; "la que más le conviene al cliente" no se construye (decidido el 2026-12-05, `etapas/etapa-3-catalogo-precios-y-promociones.md`, punto 4 de 2.3; el detalle del cálculo está en la sección 4.3 de ese plan).
- **Reprogramar** a una franja donde la promo no vale: se recalcula y se cobra la diferencia (**a confirmar con el cliente**).

---

## 7. Núcleo: catálogo

| Tabla | Qué es | Campos clave |
|---|---|---|
| `business_units` (unidades de negocio) [E1] | Salto, Gastronomía, Tienda, Eventos, Vouchers | código, nombre, orden |
| `product_categories` (categorías) [E1] | Árbol de categorías | `parent_id`, nombre, unidad de negocio por defecto, **sector de producción por defecto** (E2), visible en web / caja / QR, orden |
| `products` (productos) [E1] | Todo lo que se vende | nombre, descripción, categoría, unidad de negocio, **tipo** (ver abajo), precio base, **alícuota de IVA**, código o código de barras, `stock_item_id` (solo reventa; **opcional**: vacío = se vende sin descontar stock, ver 7.b), sector de producción (E2), imágenes, canales donde se ve, activo |
| `product_price_history` [E1] | Historial de cambios de precio | `product_id`, precio, desde, quién lo cambió |
| `bundle_groups` (grupos de un combo o paquete) [E1] | Partes de un combo, pack o paquete de evento | `bundle_product_id`, nombre ("Principal", "Bebida"), mínimo y máximo de elecciones, orden. Un componente fijo es un grupo con una sola opción |
| `bundle_group_options` (opciones del grupo) [E1] | Qué se puede elegir en cada grupo | `bundle_group_id`, `product_id`, cantidad, **base de la cantidad** (por persona o por evento: una pizza por invitado, un animador por festejo), **recargo** (por ejemplo, cambiar agua por gaseosa), opción por defecto |
| `modifier_groups` (grupos de modificadores) [E2] | Variaciones de un producto ("Ingredientes", "Punto de la carne") | nombre, mínimo y máximo de elecciones; reutilizables entre productos |
| `product_modifier_groups` [E2] | Qué grupos tiene cada producto | `product_id`, `modifier_group_id`, orden |
| `modifier_options` (opciones) [E2] | Cada variación ("sin lechuga", "extra queso") | `modifier_group_id`, nombre, recargo, **efecto en stock**: `stock_item_id` y cantidad (negativa quita un ingrediente de la receta, positiva lo agrega) |
| `product_availability` [E2] | Producto agotado ("86") por sede | `product_id`, `location_id`, disponible, hasta cuándo |

**Construido en la etapa 3 (2026-12-05)** (`etapas/etapa-3-catalogo-precios-y-promociones.md`, migraciones `0027` a `0032`). Lo que difiere de la tabla de arriba:

- `business_units`: nombre y orden, sin código (las cuatro iniciales, **Salto**, **Tienda**, **Eventos** y **Gastronomía**, entran por migración con identificador fijo; el código no depende de ninguna). Se archivan.
- `product_categories`: **dos niveles como máximo**; la visibilidad por canal y el sector de producción quedan para cuando se usen (caja y gastronomía).
- `products`: `short_description`, `description` (Markdown acotado), `sku` único opcional, `vat_rate` como código (`21` o `10_5`), `image_media_id` (una foto de la biblioteca, solo con el módulo `cms`), canales `sell_web` y `sell_pos`, orden y archivado. Sin `stock_item_id` ni código de barras todavía (entrega 2). Tipos ofrecidos en la entrega 1: `resale`, `combo`, `timed_service` (con `bookings`) y `event_package` (con `events`); `recipe` llega con la entrega 2 y `gift_card` con el bloque G. El tipo no cambia después de creado.
- `product_variants`: nombre, precio propio opcional (vacío: el del producto), `is_active` (apagar un talle) y orden; hasta 20. Sin `stock_item_id` todavía.
- `product_price_history`: una fila por cambio del precio base, del precio de una variante y por alta, cambio o baja de una regla (`change`, `price`, un resumen legible y, si corresponde, `price_rule_id`); quién y cuándo son `created_by` y `created_at`. **No se borra** (`NO_DELETE_TABLES`).
- `bundle_group_options`: además, `product_variant_id` opcional (vacía: se elige al vender o al entregar) y `quantity_basis` `per_unit` (combos), `per_person` o `per_event` (paquetes). Un grupo siempre tiene al menos una opción.

**Tipos de producto** (decidido por el usuario, tomando como referencia Vendty y lo que hay en Street Flame):

| Tipo | Ejemplo | Qué descuenta al venderse |
|---|---|---|
| `resale` (producto completo, de reventa) | Botella de gaseosa, medias | Su artículo de inventario: se compra y se vende igual |
| `recipe` (producto con receta) | Hamburguesa | Los ingredientes de su receta, con las variaciones elegidas |
| `combo` | Hamburguesa + papas + gaseosa | Lo que descuente cada producto elegido |
| `timed_service` (servicio por tiempo) | Hora de salto | Nada (ocupa aforo) |
| `event_package` (paquete de evento) | Cumpleaños con combos | Lo consumido, al cerrar el evento |
| `gift_card` | Gift card de 1 hora de salto | Nada |

Las **elaboraciones propias** (por ejemplo, una salsa de ajo y mayonesa) no son productos de venta: son artículos de inventario elaborados (ver sección 12).

**Equivalencia con Vendty** (según las capturas en `design-references/gastronomia/`):

| Vendty | Family Jump |
|---|---|
| Producto único | Producto `resale` con su artículo de inventario |
| Ingrediente (tiene inventario, no se vende) | Artículo de inventario `purchased` |
| Producto compuesto / receta | Producto `recipe` (puede usar ingredientes y subrecetas) |
| Combo / combinaciones | Producto `combo` con grupos y opciones |
| Subreceta (se usa en recetas o como adición) | Artículo de inventario `prepared` con su receta |
| Variaciones (sabor de gaseosa, tipo de pan, acompañamiento) | Grupos del combo y modificadores del producto |
| Adiciones ("Adic. crema", "Adic. brownie") | Opciones de modificador con recargo y efecto en stock |

**Surgidas de las capturas** (propuestas de Claude, **confirmadas por el usuario** el 2026-11-13):
1. **Variantes con stock propio** (`product_variants` [E1]): un producto con variantes que tienen su propio artículo de inventario y, si hace falta, su propio precio, como los sabores de una gaseosa o los **talles de las medias**. Evita cargar "Medias S", "Medias M" como productos sueltos: en la caja se elige el producto y después la variante. Campos: `product_id`, nombre, `stock_item_id`, precio propio o recargo, código de barras, activa.
2. **Subrecetas en dos modos:** `batch` (se elabora por tanda y tiene stock propio, como la salsa) u `on_demand` (se arma al momento y descuenta sus ingredientes al vender, como un mix de verduras). Ver sección 12.

### 7.b. Medias en la entrega 1, sin inventario

**Decidido por el usuario (2026-11-14):** las medias son un **producto** y, por ahora, se venden **sin control de stock**. El inventario llega con la entrega 2.

**Cómo se manejan** (propuesta de Claude, **confirmada por el usuario el 2026-11-14**: se venden también por la web y el talle se marca al entregar):

1. **Son un producto como cualquier otro.** Tipo `resale`, unidad de negocio Tienda, con su precio, su alícuota de IVA y sus **variantes por talle** (`product_variants`). Se cargan desde el admin; no hay nada especial para "medias" en el código.
2. **Regla general del núcleo:** un producto o una variante **sin artículo de inventario vinculado** (`stock_item_id` vacío) **se vende sin descontar stock**. En la entrega 1 ningún producto tiene artículo vinculado, porque el inventario todavía no existe. Sirve igual para cualquier otro producto simple que el cliente quiera vender (merchandising).
3. **Dónde se venden:**
   - En la **reserva web**, como adicional en el paso de productos (se elige la cantidad).
   - En **recepción**, junto con el salto en la misma cuenta, o sueltas en la venta de mostrador (bloque B).
   - Dentro de un **paquete de cumpleaños**, como una opción del paquete (bloque E).
4. **Talle:** en recepción se elige con un toque. En la web se compra por cantidad y el talle se marca **al entregar**, porque sin stock no se puede saber si queda un talle y el chico se las prueba ahí.
5. **Entrega de lo pagado por la web:** en el check-in aparece "para entregar: 2 pares de medias". Recepción las marca como entregadas, para no entregar dos veces ni olvidarse. Lo vendido en el mostrador queda entregado en el momento.
6. **Si se agotan:** el sistema no sabe cuántas quedan. Un encargado puede **pausar la venta web** del producto o **desactivar un talle**. Si alguien ya pagó por la web y no hay, se devuelve esa línea (el flujo de devoluciones ya existe).
7. **Reporte:** pares vendidos por talle y por día. Sale del registro de ventas y sirve para reponer mientras el conteo se lleva a mano.
8. **Facturación:** van en el mismo comprobante que el salto, etiquetadas con su unidad de negocio (Tienda).
9. **Cuando llegue el inventario (entrega 2):** se crea un artículo de inventario por talle, se vincula a cada variante y se carga el conteo inicial. Desde ese momento descuenta stock. No hay que migrar ventas ni rehacer el producto.

**Cambios en el modelo:** `sale_items` suma `product_variant_id` (opcional). La entrega de los productos que se entregan en mano (quién y cuándo) va en **un registro propio del bloque A**, porque la línea de venta no se modifica (decidido el 2026-12-05, etapa 4, punto 1 de 2.4). Lo que no se hace: ni tabla ni pantalla de stock en la entrega 1.

**Límite a tener claro:** hasta la entrega 2 el sistema no avisa que quedan pocas medias ni valoriza ese stock.

---

## 8. Núcleo: ventas, pagos, cajas y comprobantes

### 8.1. Ventas [E1 la base, E2 lo de mesas]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `sales` (ventas / cuentas) | Una venta o una cuenta abierta (qué se puede modificar y cuándo: sección 2.6) | número, `location_id`, **`booking_id`** (si es de una reserva), **`business_date`** (fecha local), **contexto** (`counter`: mostrador o check-in; `booking`: reserva; `table`: mesa; `event`; `gift_card`; `internal`: mesa interna), estado (`open`, `pending_payment`, `partially_paid`, `paid`, `voided`), `customer_id`, `organization_id`, `cash_register_id`, `seller_staff_id` (vendedor o mozo), **etiqueta** libre, **nota para el comprobante**, subtotal de lista, descuentos, total, abierta por / cerrada por, fechas |
| `sale_items` (líneas) | Cada producto vendido | `sale_id`, `product_id`, **`product_variant_id`** (opcional; el talle de las medias), copia del nombre, **unidad de negocio**, cantidad, **precio de lista**, descuento, precio final, alícuota de IVA, total de la línea, `parent_item_id` (componentes de combo, modificadores), estado (`active`, `voided`), **motivo de no cobro** y quién lo autorizó, `bill_id` (si la cuenta se dividió), `round_id` (E2), **nota** libre del ítem (por ejemplo, "bien cocida", "para el nene"), que viaja a la comanda, **`delivered_at`** y quién entregó (productos que se entregan en mano, como las medias pagadas por la web) |
| `sale_discounts` (descuentos) | Descuentos aplicados | `sale_id` o `sale_item_id`, tipo (porcentaje o monto), valor, importe resultante, motivo, `promotion_id` o cupón, **autorizado por** |
| `sale_bills` (subcuentas) [E2] | División de una mesa en varios cobros (decidido) | `sale_id`, etiqueta ("Familia Pérez"), forma (`by_items`, `equal_parts`, `by_amount`), importe objetivo, estado |

**Motivo de no cobro** en una línea (decidido en `07`, nota 6): `courtesy` (cortesía), `error` (comanda errónea), `internal_consumption` (mesa interna), y `gift_card_redemption` (ver 8.5). La línea conserva el precio de lista para valuarla, pero su total es cero: no genera pago ni movimiento de caja y sí descuenta stock.

**Descuentos inmediatos** (nota 8): se guarda el precio de lista y el descuento por separado, con motivo y autorización; el tope depende del rol.

### 8.2. Pagos [E1]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `payments` (pagos) | Cada cobro | `sale_id`, `bill_id`, importe, **es seña**, medio (`cash`, `debit`, `credit`, `mp_online`, `mp_qr`, `mp_point`, `transfer`, `gift_card`), estado (`pending`, `approved`, `rejected`, `refunded`, `charged_back`, `cancelled`), `business_date`, `gift_card_id` (si el medio es gift card), `cash_session_id` (si fue en el local), proveedor e id del pago en el proveedor, propina, cobrado por, fecha |
| `payment_provider_events` (avisos) | Webhooks recibidos de Mercado Pago | id único del evento (para no procesarlo dos veces), tipo, contenido, procesado, error |
| `refunds` (devoluciones) | Devolución total o parcial | `payment_id`, importe, motivo, id en el proveedor, estado, autorizado por |

Los **pagos parciales** (seña y saldo) son simplemente varios pagos de la misma venta.

- Los pagos con medio `gift_card` **no cuentan como ingreso** ni generan movimiento de caja (sección 2.7).
- La **propina** se guarda aparte del importe: no es venta ni lleva IVA, pero sí entra en el arqueo y en la conciliación.
- Un pago aprobado **después de vencida la retención** se confirma si la franja sigue libre; si no, se devuelve solo (ver `14`, sección 5).
- Una tarea diaria **concilia** estos pagos con Mercado Pago y avisa de diferencias (contracargos, devoluciones hechas desde su panel).

### 8.3. Puntos de cobro y caja [E1 si entra el cobro presencial; si no, E2]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `cash_registers` (puntos de cobro / cajas) | Caja Recepción, Caja Gastronomía | `location_id`, nombre, **unidades de negocio que puede cobrar**, permite ítems mixtos en el check-in, punto de venta fiscal por defecto, impresora, activa |
| `cash_sessions` (turnos de caja) | Apertura y cierre | `cash_register_id`, abierta por, fondo inicial, cerrada por, **esperado por medio de pago**, efectivo contado, diferencia, notas |
| `cash_movements` (movimientos de caja) | Todo lo que entra o sale de la caja | `cash_session_id`, tipo (`sale_payment`, `refund`, `withdrawal`: retiro, `cash_in`: ingreso, `expense`: gasto de caja), medio, importe, `payment_id`, motivo, `created_by` |

Las salidas sin cobro y los canjes de gift card **no generan movimientos de caja** (decidido: no afectan la caja diaria).

### 8.4. Comprobantes [E1 si entra la facturación; si no, E2]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `fiscal_issuer` (emisor) | Datos fiscales del cliente | CUIT, razón social, condición frente al IVA, ingresos brutos, inicio de actividades, domicilio |
| `fiscal_points_of_sale` (puntos de venta ARCA) | Puntos de venta habilitados | número, `location_id`, tipo (web service), activo |
| `fiscal_tokens` (ticket de acceso a ARCA) | El ticket vale 12 horas y lo comparten `web` y `worker` | ambiente, CUIT, servicio, ticket y firma **cifrados**, vencimiento |
| `receipts` (comprobantes) | Comprobante **fiscal o interno** | `sale_id`, `bill_id`, **clase** (`fiscal`, `internal`), **estado** (`active`, `superseded`: reemplazado por una factura posterior, `voided`), `business_date`, tipo fiscal (factura A/B/C, nota de crédito A/B/C), punto de venta, número, fecha, copia de los datos del receptor (documento, nombre, condición IVA), neto, IVA, total, **CAE** y vencimiento, estado ante ARCA (`pending`, `authorizing`, `authorized`, `rejected`, `error`), **número reservado**, **ambiente** en que se emitió (homologación o producción), **concepto** (productos, servicios o ambos) con período del servicio y vencimiento del pago, **código de condición de IVA del receptor**, **copia de los datos del emisor**, pedido y respuesta (JSON, **sin el ticket ni la firma**), datos del QR, **`source_receipt_id`** (factura que reemplaza a un interno, o nota de crédito que anula una factura) |
| `receipt_lines` | Copia de las líneas | descripción, cantidad, precio, alícuota, importe |
| `receipt_tax_breakdown` | Desglose por alícuota | alícuota, neto, IVA |
| `receipt_payments` | Qué pagos documenta cada comprobante | `receipt_id`, `payment_id`, importe. Permite un comprobante por la seña y otro por el saldo |

- Facturar más tarde un comprobante interno: se crea un comprobante fiscal con `source_receipt_id` apuntando al interno (decidido: un interno se puede facturar después). El interno pasa a `superseded` y deja de contar en "cobrado sin factura".
- **Comprobante interno según el medio de pago** (decidido por el usuario, pedido explícito del cliente): se puede emitir para cobros en **efectivo y con débito**. La lista de medios que lo permiten es configuración de negocio; los demás medios exigen comprobante fiscal. Elegir "sin factura" en un cobro requiere el permiso correspondiente (ver `15`).
- El **neto y el IVA** se calculan por alícuota de forma que neto + IVA dé exactamente el total cobrado; los descuentos se prorratean entre las líneas.
- La emisión se **serializa por punto de venta y tipo**. Ante un corte, el comprobante queda "autorizando" con su número reservado y una tarea le pregunta a ARCA **por ese número**; nunca se reintenta a ciegas. El orden completo está en `04`, sección 10.2.
- **Clave única:** ambiente, tipo de comprobante, punto de venta y número. La numeración es por punto de venta **y tipo**.
- La **fecha** del comprobante es la de Argentina y la del día en que se emite, aunque la venta sea anterior; los pendientes se emiten en orden.
- La facturación pasa por una **interfaz de proveedor fiscal**; ARCA es la primera implementación (decidido).

### 8.5. Gift cards [E1, bloque G]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `gift_card_designs` (diseños) | Plantillas que carga el cliente | nombre, imagen, disposición del texto, activa |
| `gift_cards` | Cada gift card emitida | **código público**, `design_id`, qué representa (`product_id` y cantidad, o un monto oculto), `sale_id` donde se vendió, comprador, destinatario (nombre, email, mensaje), estado (`active`, `partially_redeemed`, `redeemed`, `expired`, `cancelled`), saldo (si es por monto), vencimiento |
| `gift_card_redemptions` (canjes) | Cada uso | `gift_card_id`, `sale_item_id`, cantidad o importe, fecha |

- **Ingreso al comprar** (decidido): la venta de la gift card se cobra, entra a caja y se documenta en ese momento.
- **Canje de una gift card por producto** ("1 hora de salto"): la línea de la reserva se marca con motivo de no cobro `gift_card_redemption`, así no se cuenta dos veces como ingreso, pero sí ocupa aforo.
- **Canje de una gift card por monto** (corrección del 2026-11-14): no hay una línea que poner en cero cuando se canjean $10.000 contra una venta de $25.000. Se registra como un **pago con medio `gift_card`** por ese importe, que baja el saldo de la tarjeta y no cuenta como ingreso (sección 2.7).
- **Pases de varias visitas** (por ejemplo, 10 horas): son el mismo mecanismo que una gift card por producto con cantidad mayor a uno. **A confirmar con el cliente** si los vende.
- Los códigos son al portador: alta entropía y límite de intentos al canjear o consultar saldo.
- **Unidad de negocio del ingreso** (criterio de Claude, delegado por el usuario): si la gift card representa un producto (por ejemplo, 1 hora de salto), el ingreso cae en la **unidad de ese producto** (Salto), así los reportes por unidad reflejan lo que realmente se vende; si es por monto libre, cae en **Vouchers**.

---

## 9. Módulo Eventos y cumpleaños [E1, bloque E]

> **Requisito del usuario (2026-11-14): el cliente arma su propia oferta, y tiene que ser flexible.** Cumpleaños, eventos (una fiesta de Halloween), packs de grupos, 2x1 y promociones los crea el cliente desde la administración, con lo que quiera incluir y a los precios que quiera. **No se le pregunta qué incluye cada paquete: se le da la herramienta.** Ejemplo del usuario: un paquete básico (la hora de salto para N chicos), uno con salto y comida, y otro con salto, comida y medias.
>
> Caso de referencia que el armador tiene que poder cargar tal cual: los tres cumpleaños de Altitude (Jump, Express y Mini Kids), cada uno con sus características y con **precio distinto según el día y el horario** (lunes a jueves, viernes, sábado), **según la sala** (abierta o cerrada), con **mínimo de 10 invitados** y **1 cumpleañero bonificado** (ver `11`, sección 3).

**Cómo lo resuelve el modelo** (propuesta de Claude; el detalle se cierra en el plan de ejecución del bloque E):

| Lo que el cliente quiere definir | Con qué se resuelve |
|---|---|
| Qué incluye cada paquete (salto, comida, medias, lo que sea) | El paquete es un producto con **grupos y opciones** (`bundle_groups`, `bundle_group_options`): cada cosa incluida es un producto del catálogo, con su cantidad **por persona o por evento** |
| Modalidades de un mismo paquete (sala abierta, sala cerrada) | **Variantes** del producto (`product_variants`), cada una con sus salones posibles |
| Precio según día, horario y modalidad | **Reglas de precio** (`price_rules`) por variante, días de la semana, horario y feriado. El cliente arma sus propios grupos de días ("lunes a jueves", "viernes", "sábado") |
| Mínimo de invitados, bonificados, acompañantes, edades, duración, seña | Campos del paquete (`event_packages`) |
| Adicionales y extensiones de tiempo | Opciones del paquete con recargo |
| Un festejo que no es cumpleaños (evento de empresa, egresados) | El paquete tiene un **tipo de evento** de texto libre, y el homenajeado es **opcional**: sin homenajeado, las reglas de cumpleañero no aplican |
| Un evento con fecha propia y entrada (fiesta de Halloween) | Un producto de salto que **solo se vende para ciertas fechas y horarios**, con su precio y, si hace falta, **uso exclusivo** de la zona (`jump_products`) |
| Packs de grupos (10 pagan 8), 2x1, 3x2, descuentos | **Promociones** (`promotions`), que ya admiten "N por M", porcentaje, monto y precio fijo, con sus dos ventanas (sección 6.4) |
| Un pack armado (Family Pack de 5 entradas) | Un producto con **personas por unidad** (`jump_products`) o un combo de entradas |

Todo se carga desde pantallas pensadas para el cliente, **sin código y sin pedirnos nada**. En la entrega 1 la comida de un paquete es un producto del catálogo sin comanda ni stock; eso llega con la gastronomía.

| Tabla | Qué es | Campos clave |
|---|---|---|
| `spaces` (espacios) | Salones o sectores para eventos | `location_id`, nombre, capacidad |
| `event_packages` (paquetes) | Extensión de un producto tipo paquete | `product_id`, **tipo de evento** (texto libre: cumpleaños, evento, grupo), **lleva homenajeado** (sí/no), duración, regla de seña, `zone_id` y cupo que ocupa, **precio por persona**, **mínimo de invitados**, **cumpleañeros bonificados** y máximo de cumpleañeros, **acompañantes sin cargo** por cumpleañero, edades permitidas, **adultos cada N chicos**, **días y horarios permitidos**, espacios posibles por modalidad (la modalidad es una variante del producto, por ejemplo sala abierta o cerrada; el precio sale de las reglas de precio), **regalo automático** al cumpleañero (gift card). Las extensiones de tiempo y los adicionales son opciones del paquete (ver `11`) |
| `events` (eventos) | Un cumpleaños o evento | `booking_id`, `package_product_id`, cumpleañero (`participant_id`), `space_id`, inicio, fin, chicos y adultos esperados, estado (`reserved`, `confirmed`, `in_progress`, `closed`, `cancelled`), cerrado por, fecha de cierre, checklist |
| `event_guests` (invitados) | Invitación digital | `event_id`, token del link, participante invitado, responsable, confirmación, `signature_id` |
| `event_consumption` (consumo) | Planificado vs. real (decidido: el stock baja al cerrar) | `event_id`, `product_id`, cantidad planificada, **cantidad real validada al cierre** |

Al **cerrar y validar** el evento se generan los movimientos de stock por lo realmente consumido (por ejemplo, 30 de 50 pizzetas).

Precisiones de la revisión del 2026-11-14:
- **Un salón no puede tener dos eventos superpuestos.** Los eventos no van en franjas en punto, así que al reservar se bloquea la fila del salón y se verifica que el rango no se pise con otro evento.
- La venta de un evento queda **abierta** hasta el cierre: seña al reservar, ajuste de invitados, extras del día y saldo final (sección 2.6).
- El link de invitación vence después del evento y no muestra datos de otros invitados.

---

## 9.b. Registro de incidentes [E1 si entra, si no E2]

Sumado en la revisión del 2026-11-14 (propuesta de Claude, aceptada por el usuario). En un parque de saltos es lo primero que piden el seguro y un abogado ante un reclamo.

| Tabla | Qué es | Campos clave |
|---|---|---|
| `incident_reports` (incidentes) | Lesión, accidente o hecho relevante | `location_id`, fecha y hora, zona, `participant_id` (o datos de la persona si no está cargada), `booking_id`, **firma de consentimiento vigente en ese momento**, descripción, gravedad, qué se hizo (primeros auxilios, ambulancia, aviso al responsable), testigos, personal a cargo, adjuntos (almacenamiento privado), cargado por, estado |

- No se edita después de cerrado: las correcciones se agregan como notas.
- Lo ven solo los roles con el permiso; contiene datos de salud.

---

## 10. Módulo Web y CMS [E1]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `media_assets` (biblioteca de medios) | Fotos y videos | clave en almacenamiento (R2), tipo, formato, peso, ancho y alto, duración, **URL externa** (si es video de YouTube o Vimeo), texto alternativo, carpeta o etiquetas, variantes generadas (tamaños), subido por |
| `pages` (páginas) | Páginas de la web | slug, título, es inicio, estado, SEO (título, descripción, imagen), `published_version_id` |
| `page_versions` (versiones) | Cada versión de una página | `page_id`, **bloques** (JSON validado contra el esquema de cada tipo de bloque), nota, creada por, publicada en |
| `banners` | Banners promocionales | título, imagen escritorio, imagen celular, texto, botón (texto y destino), ubicación, **desde / hasta**, prioridad, activo |
| `navigation_items` (menú) | Menú de cabecera y pie | ubicación, texto, destino, orden |
| `faq_sections` (secciones de la ayuda) | Secciones de la página de preguntas frecuentes, ordenables por el local | nombre, orden |
| `faq_items` (preguntas frecuentes) | Preguntas de la página de ayuda pública, con **dos fuentes** (decidido, ver `17`, sección 3.1): las **nuestras** (el texto vive en el código; acá solo se guarda dónde y si se muestran) y las **del local** (texto editable). El local **ordena todas** y puede **ocultar** las nuestras | `faq_section_id`, **`system_key`** (vacío = pregunta del local), pregunta y respuesta (solo las del local; texto enriquecido saneado), **orden**, visible |

- **Por qué bloques en JSON:** una versión de página es un todo que se guarda, se previsualiza, se publica y se restaura de una vez. Cada tipo de bloque tiene su esquema validado en código; el diseño no se puede romper.
- Borrador = última versión sin publicar; publicar = apuntar `published_version_id` a esa versión y regenerar la página.
- Los bloques de packs, precios y promociones **referencian productos y promociones**, no copian datos. Si un producto referenciado se archiva, el bloque lo omite sin romper la página.
- Cada bloque guarda la **versión de su esquema**: cuando un tipo de bloque cambia, las versiones viejas del historial se pueden seguir abriendo y restaurando.
- Las páginas pre-renderizadas se regeneran al **publicar**, al **cambiar un precio o una promo** que muestran, y **por tiempo** cuando empieza o vence un banner o una promo. Si solo se regeneraran al publicar, un banner programado no desaparecería solo.
- Los medios de la web van al almacenamiento **público**; firmas, PDF e importaciones, al **privado** (ver `14`, sección 4). Reglas de saneado y subida: `14`, sección 7.

---

## 11. Módulo Gastronomía [E2]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `production_sectors` (sectores de producción) | Cocina, caja, barra (decidido: la comanda sale según el producto) | `location_id`, nombre, impresoras y/o pantalla asignadas |
| `dining_areas` (salones) | Sectores de mesas | `location_id`, nombre |
| `tables` (mesas) | Cada mesa | área, nombre o número, lugares, **token del QR**, **posición, forma** (redonda, cuadrada, rectangular), **tamaño y rotación** en el plano, **tipo** (`regular`, `internal`) |
| `floor_elements` (elementos del plano) [opcional] | Barras, plantas, escaleras, sillones: solo para que el plano se parezca al salón real | área, tipo, posición, tamaño, rotación |
| `table_sessions` (ocupación de mesa) | Mesa abierta | `table_id`, `sale_id` (la cuenta), mozo, comensales, abierta y cerrada |
| `order_rounds` (rondas) | Cada envío a producción | `sale_id`, canal (`waiter`, `qr`, `counter`, `checkin`), enviado por, fecha |
| `kitchen_tickets` (comandas) | Una comanda por sector y ronda | `round_id`, `production_sector_id`, estado (`pending`, `in_progress`, `ready`, `delivered`), impresa, lista, **reimpresiones** (quién y cuándo) |
| `kitchen_ticket_items` | Ítems de la comanda | `kitchen_ticket_id`, `sale_item_id`, estado, notas |
| `internal_consumers` (beneficiarios de consumo interno) | Socios, dueños, empleados | nombre, tipo, `staff_member_id`, tope |

- La comanda del **check-in** se genera al cobrar (decidido): la venta de contexto `counter` crea su ronda y sus comandas en ese momento.
- **Pedidos por QR de mesa:** el QR es fijo, así que solo se aceptan pedidos si el personal abrió la mesa (hay una `table_session` activa). Evita que alguien con una foto del QR mande pedidos a cocina.
- El **saldo de una mesa interna** se calcula sumando las líneas con motivo `internal_consumption` del beneficiario, valuadas **a costo final** (confirmado por el cliente el 2026-11-14, para empleados y para socios o gerentes): el costo del producto terminado, no su precio de lista.

---

## 12. Núcleo: inventario, recetas y elaboraciones [E2; en la entrega 1 las medias se venden sin inventario, ver 7.b]

> Referencia: el costeo de Street Flame (instancia de menu-qr) ya tiene ingredientes, recetas con merma y precios por proveedor. Hay que **mejorarlo**, no copiarlo. Diferencias principales: allá las recetas solo sirven para calcular costos (el stock se lleva por producto terminado, en enteros), no hay sub-recetas, los combos son "cantidad + sabores" y las unidades son de EE.UU. Acá **cada venta descuenta los ingredientes reales**, hay elaboraciones propias, combos con variaciones, unidades métricas y cantidades con decimales.

### 12.1. Tablas

| Tabla | Qué es | Campos clave |
|---|---|---|
| `stock_items` (artículos de inventario) | Todo lo que se guarda en stock | nombre, **tipo** (`purchased`: se compra, como pan, carne, mayonesa o gaseosa; `prepared`: elaboración propia, como la salsa de ajo), **modo** de las elaboradas (`batch`: por tanda, con stock propio; `on_demand`: se arma al vender), **unidad base** (g, cc o unidad), categoría, unidad de negocio (para atribuir costos), **costo actual** (promedio), stock mínimo, activo |
| `stock_item_presentations` (presentaciones) | Cómo viene o se cuenta (frasco de 500 g, caja de 12) | `stock_item_id`, nombre, cantidad en unidad base, código de barras. Sirven para comprar y para **contar** ("medio frasco") |
| `recipes` (recetas) | La receta de un producto o de una elaboración | dueño: un producto `recipe` **o** un artículo `prepared`; **rendimiento** (por ejemplo, 1 hamburguesa, o 1.200 g de salsa por tanda), notas de preparación |
| `recipe_lines` (ingredientes de la receta) | Cada ingrediente | `recipe_id`, `stock_item_id` (comprado **o elaborado**: así una receta usa otra), cantidad, unidad, **% de merma** |
| `production_batches` (elaboraciones) | Cada vez que se prepara una tanda de algo propio | artículo elaborado, `recipe_id`, cantidad producida, costo total, fecha, quién |
| `warehouses` (depósitos) | Dónde está el stock | `location_id`, nombre (depósito, cocina, barra) |
| `stock_balances` (existencias) | Stock actual | `stock_item_id`, `warehouse_id`, cantidad (puede quedar **negativa** con alerta, para no frenar la venta si falta cargar una compra; decidido, configurable) |
| `stock_movements` (movimientos de stock) | Toda entrada o salida | `stock_item_id`, `warehouse_id`, **tipo** (`purchase`, `sale`, `production_input`, `production_output`, `courtesy`, `error`, `internal_consumption`, `event_consumption`, `waste`, `count_adjustment`, `transfer`, `initial`), cantidad (+/−), **costo unitario del momento**, referencia (línea de venta, compra, elaboración, evento, conteo), motivo, `created_by` |
| `inventory_counts` (conteos) | Inventario físico | depósito, fecha, estado, quién |
| `inventory_count_lines` | Cada artículo contado | `stock_item_id`, cantidad según el sistema, **cantidad contada** (en unidad base o en presentaciones), diferencia, motivo |
| `stock_valuation_snapshots` (fotos de valuación) | **Capital en inventario** por fecha (nota 10) | fecha, `stock_item_id`, cantidad, costo unitario, total |

Precisiones de la revisión del 2026-11-14:
- **Un solo depósito por sede para empezar.** La tabla `warehouses` existe, pero transferir entre depósito, cocina y barra es una carga diaria que va contra la simplicidad. Se habilitan más depósitos solo si el cliente lo pide.
- Los **costos unitarios** se guardan con seis decimales (`DECIMAL(16,6)`).
- Las líneas de receta se guardan **en la unidad base** del artículo; la conversión se hace al cargar, no al vender.
- Las recetas que usan otras recetas se validan para que **no formen un ciclo**.
- **Stock negativo y costo promedio:** mientras el stock está en negativo se usa el último costo conocido, y el promedio se recalcula cuando entra la compra.

Las **unidades son las de Argentina** (decidido): **gramos y kilos**, **centímetros cúbicos y litros**, y **unidades**. Nada de libras, onzas ni galones. Las conversiones se definen en código, agrupadas por magnitud (peso, volumen, unidades); cada artículo guarda su stock en su unidad base (g, cc o unidad).

### 12.2. Cómo descuenta una venta

```
Venta de 1 combo (hamburguesa sin lechuga + papas + agua→gaseosa)
 ├─ Hamburguesa (receta)
 │    ├─ pan 1 u, carne 150 g (+ % de merma), queso 1 feta
 │    ├─ lechuga 20 g → la quita el modificador "sin lechuga"
 │    └─ salsa de ajo 30 g → descuenta la SALSA, no la mayonesa ni el ajo
 ├─ Papas fritas (receta) → papas 200 g, aceite…
 └─ Gaseosa (reventa) → 1 botella
```

- La salsa (modo `batch`) ya descontó la mayonesa y el ajo **cuando se elaboró la tanda** (`production_input` de los ingredientes y `production_output` de la salsa). Al vender, solo se descuenta la salsa (decidido por el usuario).
- El descuento ocurre cuando el ítem se envía a producción o se cobra (en el check-in, al cobrar). Las cortesías, errores y consumo interno descuentan igual, con su propio tipo de movimiento. Los eventos, al cerrar.

### 12.3. Merma y ajuste a la realidad

Tres mecanismos, porque siempre hay pérdida (decidido: tiene que ser flexible):
1. **Merma esperada** en cada ingrediente de la receta (por ejemplo, la carne pierde peso al cocinarse).
2. **Merma registrada** cuando pasa algo concreto (se venció, se cayó): movimiento `waste` con motivo.
3. **Conteo físico:** si el sistema dice que queda un frasco de mayonesa y queda medio, se carga "0,5 frasco" y el sistema genera el ajuste (`count_adjustment`).

Con eso sale un reporte de **consumo teórico vs. real**: la diferencia es la merma no explicada, útil para detectar errores o pérdidas.

### 12.4. Costos

- El **costo promedio** de un artículo comprado se actualiza con cada compra.
- El costo de una **elaboración** es la suma de sus ingredientes al momento de prepararla.
- El **costo teórico de un producto** (food cost) es la suma de su receta, y con el precio de venta da el **margen** por producto.
- **Capital en inventario** = existencias × costo.
- **A confirmar con el contador:** costo promedio ponderado o último costo.

---

## 13. Módulo Compras y proveedores [Luego]

| Tabla | Qué es | Campos clave |
|---|---|---|
| `suppliers` (proveedores) | Proveedores | nombre, CUIT, condición IVA, contacto |
| `supplier_products` (producto por proveedor) | Cómo vende cada proveedor cada artículo (decidido: precio por proveedor) | `supplier_id`, `stock_item_id`, código del proveedor, marca, presentación (cantidad y unidad del paquete), **precio actual**, precio normalizado por unidad base |
| `supplier_price_history` (historial de precios) | Evolución para comparar | `supplier_product_id`, precio, fecha, origen |
| `purchases` / `purchase_lines` (compras) | Factura de compra | proveedor, tipo y número de comprobante, fecha, neto, IVA por alícuota, total, estado de constatación en ARCA; líneas con cantidad, precio y alícuota. Genera movimientos de stock y actualiza costos |
| `expenses` / `expense_categories` (gastos) | Gastos que no son mercadería | categoría, unidad de negocio, importe, IVA, comprobante |

Libro IVA Compras = compras + gastos con comprobante.

---

## 14. Módulos posteriores [Luego]

| Módulo | Tablas principales |
|---|---|
| **Fidelización** | `loyalty_accounts` (saldo de puntos por cliente; arranca con el **saldo importado de Neftis** guardado en `customers`), `loyalty_transactions` (suma, canje, vencimiento, ajuste; con `sale_id`), `rewards` (catálogo de canjes). Las reglas (puntos por peso y por unidad de negocio) van en `settings`. El canje es un medio de pago que no genera ingreso (sección 2.7) |
| **CRM y automatizaciones** | `segments` (reglas en JSON, calculados), `message_templates` (email y WhatsApp, con estado de aprobación de Meta), `campaigns`, `campaign_recipients`, `automations` (disparadores: cumpleaños en N días, visita sin gastronomía, consentimiento por vencer, recordatorio de turno). `notifications_log` ya existe desde la entrega 1 |
| **Bandeja de mensajes** | `inbox_channels` (WhatsApp, Instagram, Messenger, email, TikTok), `conversations` (canal, hilo externo, `customer_id`, asignada a, estado, etiquetas), `messages` (entrada o salida, texto, adjuntos, id externo, estado), `quick_replies` |
| **Gestión de personal** (pedida el 2026-11-14 para una etapa siguiente; **sin diseñar**) | Tablas tentativas, solo para dimensionar: condiciones de contratación (jornalizado o mensualizado, valor, vigencia), fichadas con ubicación, turnos planificados, ausencias, períodos y conceptos de liquidación, adelantos. Se apoya en `staff_members` y en las coordenadas de `locations`. Los datos laborales no van en `staff_members`. Ver `16-gestion-de-personal.md` |

---

## 15. Resumen por etapa

| Etapa | Entidades |
|---|---|
| **E1** | settings, locations, business_hours, holidays, calendar_exceptions, audit_log, import_jobs, number_sequences, jobs, notifications_log · users, staff_members, roles, role_permissions, staff_permission_grants, staff_member_locations, enrolled_devices, staff_sessions, action_approvals, permission_defaults_applied, rate_limit_counters, idempotency_keys, service_heartbeats · customers, customer_link_requests, marketing_consents, participants, customer_participants, organizations, billing_profiles · legal_documents, legal_document_versions, consent_signatures, consent_signature_participants · zones, jump_products, slot_templates, time_slots, slot_blocks, booking_slot_allocations, bookings, booking_items, booking_participants · price_rules, promotions, promotion_products · business_units, product_categories, products, product_price_history, bundle_groups, bundle_group_options, product_variants · sales, sale_items, sale_discounts, payments, payment_provider_events, refunds · media_assets, pages, page_versions, banners, navigation_items, faq_sections, faq_items |
| **E1, bloques A a H** (decidido el 2026-11-14 que entran; el alcance es flexible y la prioridad son las reservas, ver `10`) | cash_registers, cash_sessions, cash_movements · fiscal_issuer, fiscal_points_of_sale, fiscal_tokens, receipts, receipt_lines, receipt_tax_breakdown, receipt_payments · gift_card_designs, gift_cards, gift_card_redemptions · spaces, event_packages, events, event_guests, event_consumption · incident_reports |
| **E2** | sale_bills, modifier_groups, product_modifier_groups, modifier_options, product_availability · production_sectors, dining_areas, tables, floor_elements, table_sessions, order_rounds, kitchen_tickets, kitchen_ticket_items, internal_consumers · stock_items, stock_item_presentations, recipes, recipe_lines, production_batches, warehouses, stock_balances, stock_movements, inventory_counts, inventory_count_lines, stock_valuation_snapshots |
| **Luego** | coupons · suppliers, supplier_products, supplier_price_history, purchases, purchase_lines, expenses, expense_categories · fidelización, CRM y bandeja de mensajes |

Son unas **128 tablas** en total. Unas **65 son del núcleo de la entrega 1** (incluidas seis tablas técnicas de la etapa 0) (más las de Better Auth), 19 de los bloques A a H, 25 de la entrega 2 y unas 20 quedan para después. La gestión de personal (`16`) no está contada.

## 16. Preguntas abiertas del modelo

Resueltas el 2026-11-13: nombres y código en inglés (decidido); franjas de una hora en punto con 50 min de salto (decidido, detalle a confirmar); unidad de negocio de la gift card (criterio de Claude, sección 8.5); stock con productos de reventa, con receta, combos, variaciones y elaboraciones propias (decidido, sección 12).

Resueltas después: franjas de 50 + 10 con recambio configurable y sin productos de media hora; stock negativo permitido con alerta; reservas sin participantes nombrados hasta el check-in; saltador anónimo como atajo; retención de 15 minutos; unidades argentinas (todo decidido por el usuario).

Resueltas en la revisión del 2026-11-14 (propuestas de Claude aceptadas por el usuario): varias ventas por reserva; comprobante atado a los pagos; comprobante interno permitido en efectivo y débito (decisión del usuario); gift card por monto como medio de pago; fecha de negocio; promos con dos ventanas; firmas grupales atadas a la reserva; fusión de fichas y vínculo de cuenta por DNI; cola de tareas en MySQL; notificaciones y secuencias en la entrega 1; registro de incidentes; un depósito por sede para empezar.

Siguen abiertas:
1. **Método de valuación del inventario**: costo promedio ponderado o último costo (con el contador).
2. **Consentimiento de los saltadores anónimos** (sección 6.3): lo decide el cliente, con su abogado.
3. **Con el contador:** si seña y saldo llevan cada uno su comprobante, y cuándo se factura una gift card.
4. **Con el cliente:** si varias promos se combinan, qué pasa al reprogramar a una franja sin promo, y si vende pases de varias visitas. (Los paquetes de cumpleaños y su anticipación ya no son pregunta: los configura el cliente.)

Confirmado por el cliente el 2026-11-14: el consumo interno (empleados, socios y gerentes) se contabiliza **a costo final**.

Confirmadas por el usuario el 2026-11-14: roles y permisos (un rol por persona más permisos extra, sección 4.2 y `15`), el vínculo de cuenta por DNI con verificación (`14`, sección 2.2) y las medias sin inventario en la entrega 1 (sección 7.b).

(La llegada tarde quedó resuelta: el salto arranca en punto y la familia llega 15 minutos antes.)
