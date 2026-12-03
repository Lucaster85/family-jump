# Etapa 2: clientes, familias y consentimientos. Plan de ejecución

> **Plan aprobado por el usuario y ejecutado** (escrito el 2026-12-01; aprobado y ejecutado el 2026-12-02; registro del cierre al final de C10 y revisión de seguridad en `etapa-2-revision-de-seguridad.md`). La regla del proyecto es que sin plan de ejecución revisado Sonnet no decide nada por su cuenta (`10`, sección 1.c). Baja a detalle las 6 tareas de la etapa 2 de `10-plan-por-etapas.md` (2.1 a 2.6) y sigue el formato de `etapa-0-base.md` y `etapa-1-web-y-cms.md`.
>
> Lo que viene de decisiones del usuario está en `09` (sección 5), `14` (secciones 2.1, 2.2 y 4), `15` y `17`, y acá solo se referencia. Lo que este plan define por primera vez está en la sección 2.2 (**propuestas de Claude, aprobadas por el usuario el 2026-12-02**) y los siete puntos que cambiaban el alcance o contradecían un documento, en la sección 2.3 (**todos aceptados**). Lo confirmado está en la sección 7.

## 1. Reglas para quien ejecuta

Valen las de `etapa-0-base.md`, sección 1 (leer antes de empezar, un paso por ejecución, no decidir nada por cuenta propia, pruebas en la misma ejecución, cambios de base solo por migración, código en inglés e interfaz en español rioplatense, sin secretos, nada propio de un cliente, un solo componente para cada cosa, resumen al cerrar cada paso). Además:

1. **Leer antes de empezar:** `CLAUDE.md`, este documento completo, `09` secciones 1, 2.8 y 5, `14` completo, `15` secciones 3 a 9, `17` secciones 2 y 3, y `etapa-0-base.md` sección 5 (convenciones de base, acciones y pantallas).
2. **Lo que ya existe y se reutiliza** (no se vuelve a construir): `defineAction` (con transacción, idempotencia, límite de pedidos y PIN en el momento), `authorize`, `audit_log`, la cola de tareas y el worker, el almacenamiento privado con enlaces firmados, el email preparado (`sendEmail`, proveedor `none`), el texto enriquecido acotado de la etapa 1 (`src/core/web/richtext.ts` y `RichTextField`), los puestos enrolados (`resolveDevice`, sesiones con PIN), `signPayload` y `verifySigned` (`src/core/staff-auth/crypto.ts`), el ingreso de clientes (P9, `getCustomerSession`), las preguntas frecuentes nuestras (`src/content/faq/index.ts`) y los componentes de `src/ui` (`SearchBar`, `ListFilters`, `CardList`, `LookupSelect`, `Dialog`, `ConfirmDialog`, `Tabs`, `DateField`, `CheckboxField`, `StatusBadge`).
3. **Si falta un componente de `src/ui`, se mejora o se crea ahí**; una pantalla nunca arma el suyo.
4. **Mobile first sin excepciones:** cada pantalla se construye para 360 px y se prueba así antes de mirar tablet y escritorio. La recepción usa tablet: probar también a 768 px.
5. **Datos de clientes y de menores:** ninguna prueba, semilla ni captura usa datos reales. Los nombres de las pruebas salen de las fábricas de `tests/helpers/factories.ts`.

## 2. Decisiones de este plan

### 2.1. Ya decididas por el usuario (fuentes)

| # | Decisión | Dónde |
|---|---|---|
| U1 | El núcleo habla de **clientes** (adulto responsable) y **participantes** (quien salta), con relaciones; un chico puede tener dos responsables; el adulto que salta es su propio participante | `09`, sección 5.1 |
| U2 | **Los datos se cargan una sola vez:** el cliente que vuelve se busca por documento, teléfono o email y se autocompleta con sus hijos | `00`, sección 5.8 |
| U3 | **Nunca mostrar ni autocompletar datos de un cliente o de un menor sin sesión verificada.** El portal autoriza por pertenencia | `14`, secciones 2.1 y 4 |
| U4 | **Vínculo de cuenta por DNI con verificación:** email coincidente se vincula solo; si no, código al email de la ficha o aprobación en recepción; al vincular se fusionan las fichas | `14`, sección 2.2 |
| U5 | **Consentimientos versionados**, cargados por el cliente; "exige volver a firmar"; una firma cubre a varios participantes; la cobertura se evalúa por tipo de documento | `09`, sección 5.2 |
| U6 | **Firma grupal de contingentes** por un responsable, y firma por **"N saltadores sin identificar"**, que valen solo para su reserva | `09`, secciones 5.2 y 6.3 |
| U7 | Evidencia de la firma: imagen, IP, navegador, hash, **PDF del texto firmado** y **copia por email** al firmante; todo en el almacenamiento **privado** | `14`, sección 4 |
| U8 | **Email preparado pero sin servicio:** nada puede depender de que un email llegue | `CLAUDE.md`, `18` sección 9 |
| U9 | **Opt-in de marketing** con historial (cuándo, canal y texto); los chicos de contingentes quedan sin opt-in | `09`, sección 5.1; `14`, sección 4 |
| U10 | **Fusión de fichas duplicadas** con permiso y auditoría; nada a medias | `09`, secciones 2.8 y 5.1 |

### 2.2. Propuestas de Claude, aprobadas por el usuario (2026-12-02)

| # | Propuesta | Por qué |
|---|---|---|
| K1 | **Clientes son núcleo, sin módulo.** Fichas, familias, facturación, opt-in y vínculo de cuenta funcionan siempre. **Textos legales y firmas** pertenecen al módulo `consents` (ya existe en el catálogo): apagado, no hay pantallas de legales, ni estado de firma, ni "Firmar". **Instituciones** pertenecen al módulo `groups` (contingentes): apagado, no aparecen | `02`, sección 4 (clientes es núcleo); "lo que no se usa no existe" |
| K2 | **Permisos nuevos** (detalle en 3.1): `customers.view`, `customers.edit`, `customers.merge`, `customers.link_approve`, `consents.collect`, `legal.edit` y `legal.publish`. Recepción recibe ver, editar, aprobar vínculo y tomar firmas; encargado, todo menos legales; admin, todo | Lista tentativa de `15`, sección 7 |
| K3 | **Normalización para buscar y detectar duplicados** (reglas y ejemplos en 4.1): documento sin puntos ni espacios y en mayúsculas; email en minúsculas y sin espacios; teléfono a 10 dígitos argentinos (sin `+54`, sin `9`, sin `0`, sin `15`). La búsqueda decide sola si lo escrito es un email, un número o un nombre | `09` pide la copia normalizada pero no la regla |
| K4 | **Sin clave única por documento.** Entre recepción, web e importaciones va a haber duplicados: la base no los impide; el sistema **avisa al cargar** ("¿Es esta persona?") y se resuelven con la fusión. Única clave única: `customers.user_id` | Una clave única frenaría la importación de Neftis y la carga en recepción en pleno pico |
| K5 | **Participante:** fecha de nacimiento **obligatoria en los formularios** y nula en la base (por las importaciones). El adulto que salta se carga con el interruptor **"También salta"**, que crea su participante `self` con sus mismos datos | Las edades las usan las zonas (etapa 4); el adulto no carga dos veces sus datos |
| K6 | **Textos legales: cuatro tipos fijos**, creados por migración con identificador fijo: deslinde para saltar (`jump_waiver`, se firma, vence a los **365 días**), deslinde de grupos (`group_waiver`, se firma, sin vencimiento propio), términos de la web (`web_terms`, se acepta) y privacidad (`privacy`, se acepta). El cliente edita nombre, texto y vigencia; no crea tipos nuevos, porque cada tipo tiene un uso en el código | El código necesita saber qué texto pedir en cada lugar. 365 días es el valor inicial de `18`, 6.1 |
| K7 | **Versiones:** una sola en borrador por documento; publicar la vuelve vigente y retira la anterior; la **primera versión siempre exige firmar**; una versión publicada no se edita ni se borra. Texto en el **Markdown acotado de la etapa 1** (sin títulos: un título se escribe como párrafo en negrita) | Reutiliza lo que ya está probado y saneado |
| K8 | **Captura de la firma con `signature_pad`** (librería nueva, chica y sin dependencias). El navegador manda un PNG; el servidor lo valida, lo vuelve a codificar con `sharp` y rechaza una firma en blanco | `02`, 5.c dejó abierta la herramienta |
| K9 | **La imagen de la firma se guarda en la base dentro de la transacción** (texto base64, temporal) y una tarea la sube al almacenamiento privado junto con el PDF y la borra de la base. Así la firma queda guardada entera o no queda, sin llamar a R2 adentro de la transacción (`09`, 2.8) | Subir antes de la transacción deja archivos huérfanos; subir adentro rompe la regla |
| K10 | **PDF con `pdf-lib`** (librería nueva, JavaScript puro), generado por el **worker** con las fuentes estándar. Los caracteres que esas fuentes no tienen (emojis, por ejemplo) se reemplazan, con prueba | `pdf-lib` empaqueta con esbuild sin archivos aparte (el worker se empaqueta así); `pdfkit` necesita archivos de fuentes en disco |
| K11 | **Huella de la firma:** SHA-256 de un JSON canónico con documento, versión y huella de su texto, datos del firmante, participantes, reserva, institución, canal, fecha y huella de la imagen (4.4). Se imprime en el PDF | Detecta cualquier cambio posterior |
| K12 | **Copia por email con el PDF adjunto**, solo si hay proveedor de email: se suma `attachments` a la interfaz del email (el adjunto se lee del almacenamiento privado al enviar). **Sin email, el PDF se descarga** desde la cuenta del cliente y desde su ficha | U8: nada depende del email |
| K13 | **Firma en la tablet desde la ficha del cliente** (vista cerrada en un puesto enrolado): recepción elige a quién cubre, la tablet pasa a una pantalla sin menú y, al terminar, vuelve a pedir el PIN del operador. Adelanta una parte del bloque A | La mayoría de las familias llega sin cuenta (punto 4 de 2.3) |
| K14 | **Fusión:** el personal elige qué ficha sobrevive; los campos vacíos se completan con los de la otra; **dos fichas con cuenta web no se fusionan**; las referencias a fichas y participantes están en **una lista en el código** que una prueba estructural compara con las claves foráneas; también se fusionan **participantes duplicados de una misma familia** | Las tablas de las etapas siguientes (reservas, ventas) se suman a la lista y la prueba avisa si alguien se olvida |
| K15 | **Tablas que no se borran:** nueva lista `NO_DELETE_TABLES` en `src/core/instance/setup.ts` (sin `DELETE`, con `UPDATE`): `legal_document_versions`, `consent_signatures`, `consent_signature_participants`, `marketing_consents`. Llevan `UPDATE` porque la tarea del PDF y la fusión las modifican; la integridad de lo firmado la da la huella | `14`, sección 1.4: lo que es evidencia solo se agrega |
| K16 | **Direcciones del portal:** `/cuenta` (inicio), `/cuenta/completar`, `/cuenta/familia`, `/cuenta/datos`, `/cuenta/facturacion`, `/cuenta/consentimiento` (firmar), `/cuenta/consentimientos` (historial), `/cuenta/comunicaciones`, `/cuenta/vincular`, `/cuenta/aceptar`. Públicas: `/terminos` y `/privacidad`. Puesto: `/firma`. Todas se suman a las rutas reservadas del CMS | D2 de la etapa 0 (direcciones en español) y W6 de la etapa 1 |
| K17 | **Opt-in:** dos canales (email y WhatsApp), **apagados por defecto**, con un texto en el código que lleva el nombre del negocio; cada cambio agrega una fila (nunca se edita). La baja con un toque en cada email de marketing llega con el primer email de marketing (CRM, más adelante): hoy no hay ninguno | `14`, sección 4 |
| K18 | **Notas de salud:** las notas de clientes y participantes las ve quien tiene `customers.view` (recepción), con la etiqueta "Para el ingreso: alergias, cuidados" y sin mostrarse en listas ni en búsquedas. No se crea un permiso aparte | `14`, sección 4 pide que las vea solo quien las necesita en el ingreso, y ese es recepción |
| K19 | **Instituciones con módulo `groups`.** Una empresa que pide factura A desde una familia usa los **datos de facturación del cliente**, que no dependen del módulo | K1 |
| K20 | **Selector de clientes:** se mejora `LookupSelect` para que acepte una **función de búsqueda propia** (con permiso), además de una clave de lookup. Lo usan la fusión, el responsable de una institución y, en la etapa 4, la carga rápida. Si el componente no lo permite sin romperse, se frena y se pregunta | Los lookups nunca devuelven clientes (D15), y un segundo selector rompería "un solo componente" |

### 2.3. Siete puntos que cambian algo (todos aceptados por el usuario)

Los puntos 1 y 3 se aceptaron el 2026-12-02 uno por uno; los demás, el mismo día, junto con el resto del plan. Donde un punto dice "propuesta", vale como decidido.


1. **La firma grupal y la de "N saltadores sin identificar" no se pueden terminar en esta etapa.** Las dos valen **solo para su reserva** (`09`, 5.2), y las reservas son de la etapa 4. **Aceptado por el usuario el 2026-12-02** (anotado en `10`, etapa 4 y bloques A y F): en esta etapa se construyen las columnas (`booking_id`, `organization_id`, `anonymous_count`, canal `group_link`) y la **regla de cobertura completa con sus pruebas**; el **enlace de firma del contingente** se construye en el bloque F y la firma anónima en el check-in (bloque A), cuando exista la reserva. `booking_id` queda sin clave foránea hasta que la migración de reservas la agregue.
2. **Sin servicio de email, dos cosas no funcionan en producción** hasta contratarlo (`18`, sección 9): la **copia del PDF por email** y el **código para vincular la cuenta por DNI**. Se construyen y se prueban con el doble de prueba; sin proveedor, el PDF se descarga y el vínculo va directo a **aprobación en recepción**. No frena la etapa.
3. **`14`, sección 2.2 se contradice:** pide mostrar el email de la ficha enmascarado (`ma•••@gmail.com`) y, a la vez, dar siempre el mismo mensaje para no confirmar si un DNI existe. Mostrar el email enmascarado **confirma que el DNI existe** (y deja ver a quién pertenece). **Propuesta (en C9):** no se muestra ningún email; el mensaje es siempre "Si tenemos datos con ese documento, te mandamos un código al email que figura en ellos", con el campo para el código y la salida "Pedilo en recepción". **Aceptado por el usuario el 2026-12-02**; `14`, sección 2.2 ya está corregida.
4. **La firma en la tablet de recepción** (K13) es parte del bloque A ("validación y firma de consentimientos en tablet"). Se propone adelantarla porque la mayoría de las familias llega sin cuenta y sin ella no hay cómo firmar en el local hasta el bloque A. El bloque A solo la conecta con el check-in. **Aceptado: se adelanta** (anotado en `10`, bloque A).
5. **No están los textos legales reales** (`18`, 1.6, abogado). La etapa se construye y se prueba con un **texto de prueba** marcado como tal; **no sale a producción** hasta tener el del abogado. Tampoco hay respuesta sobre los saltadores anónimos (`18`, 2.12 y 6.3): por el punto 1, no frena esta etapa.
6. **"Mis reservas" del portal** (tarea 2.2) no tiene qué mostrar hasta la etapa 4. No se muestra ni como "próximamente" (`00`, sección 5.1); la etapa 4 lo suma.
7. **Las maquetas de la cuenta** (pendientes de la tarea 1.1, `etapa-1-web-y-cms.md` 2.3.4) se hacen en C5 con la identidad neutra de la etapa 1; el diseño final sigue esperando el material del cliente.

### 2.4. Cuentas y accesos que tiene que crear el usuario

Ninguna nueva. Usa la base, R2 (privado), la cola y el ingreso con Google que ya existen. El servicio de email sigue sin contratar (punto 2 de 2.3).

## 3. Orden de ejecución

Cada fila es **una rama y un commit** (`/feature-start`, `/feature-finish`). El orden pone primero lo que usa recepción (el corazón de la carga rápida de la etapa 4) y deja el vínculo de cuenta al final porque necesita la fusión.

| Paso | Tarea | Qué | Tamaño |
|---|---|---|---|
| C1 | 2.1 (parte 1) | Fichas de clientes y familias en recepción: búsqueda, alta rápida, ficha, aviso de duplicados | L (con C2) |
| C2 | 2.1 (parte 2) | Instituciones y datos de facturación | — |
| C3 | 2.3 | Textos legales versionados: editor, publicar, "exige volver a firmar", páginas `/terminos` y `/privacidad` | M |
| C4 | 2.4 (parte 1) | Firma y cobertura: núcleo, PDF, copia por email, estado en la ficha y **firma en la tablet** | L (con C6) |
| C5 | 2.2 | Portal del cliente: completar datos, mi familia, mis datos, facturación, aceptación de términos y privacidad | L |
| C6 | 2.4 (parte 2) | Firma desde el celular, mis consentimientos y aviso de versión nueva | — |
| C7 | 2.5 | Opt-in de marketing con historial y nueva aceptación de privacidad | S |
| C8 | 2.6 (parte 2) | Fusión de fichas y de participantes duplicados | M (con C9) |
| C9 | 2.6 (parte 1) | Vincular una cuenta nueva con una ficha existente | — |
| C10 | Cierre | Revisión de seguridad, recorrido en celular y tablet, registro y documentos | — |

### 3.1. Permisos nuevos (se suman al catálogo en el paso que los usa)

| Permiso | Grupo | Módulo | Con PIN | Roles por defecto | Paso |
|---|---|---|---|---|---|
| `customers.view` | Clientes | — | Sí | admin, manager, reception | C1 |
| `customers.edit` | Clientes | — | Sí | admin, manager, reception | C1 |
| `customers.merge` | Clientes | — | No | admin, manager | C8 |
| `customers.link_approve` | Clientes | — | Sí (siempre pide el PIN) | admin, manager, reception | C9 |
| `legal.edit` | Legales | `consents` | No | admin | C3 |
| `legal.publish` | Legales | `consents` | No | admin | C3 |
| `consents.collect` | Clientes | `consents` | Sí | admin, manager, reception | C4 |

Los permisos nuevos se asignan por defecto **al desplegar** (mecanismo de `permission_defaults_applied`): no hace falta una migración como la `0018`, que fue necesaria porque esos permisos ya se habían asignado antes de sumarle el rol.

### 3.2. Menú del sistema interno

| Entrada | Dirección | Grupo | Permiso | Módulo | Paso |
|---|---|---|---|---|---|
| Clientes | `/admin/clientes` | Clientes | `customers.view` | — | C1 |
| Instituciones | `/admin/clientes/instituciones` | Clientes | `customers.view` | `groups` | C2 |
| Textos legales | `/admin/legales` | Legales | `legal.edit` | `consents` | C3 |

Las categorías de ayuda nuevas son las mismas: **Clientes** y **Legales**.

## 4. Convenciones de esta etapa

### 4.1. Normalización y búsqueda (`src/core/customers/normalize.ts`)

| Dato | Regla | Ejemplos |
|---|---|---|
| Documento | Sin puntos, espacios ni guiones; en mayúsculas. DNI: 7 u 8 dígitos. Pasaporte: 6 a 12 letras o números. Otro: 4 a 20 | `30.123.456` → `30123456`; `aa 123456` → `AA123456` |
| Email | Sin espacios en los extremos, en minúsculas. No se tocan los puntos de Gmail | `  Ana@Mail.COM ` → `ana@mail.com` |
| Teléfono | Solo dígitos; se sacan, en este orden, `00` inicial, `54` inicial, `9` inicial y `0` inicial; si quedan 12 dígitos, se saca el primer `15` que aparezca en las posiciones 3 a 5 (después de la característica). Válido si quedan 10 dígitos; si no, se guarda lo que quedó y no cuenta para duplicados | `+54 9 11 2345-6789` → `1123456789`; `011 15 2345 6789` → `1123456789`; `0351 15 512 3456` → `3515123456` |

**Búsqueda** (`searchCustomers`): sin fichas fusionadas ni archivadas, hasta 20 resultados.
- Si lo escrito tiene `@`: coincidencia exacta de email normalizado.
- Si son solo dígitos (con o sin puntos, espacios o guiones) y al menos 7: documento normalizado igual, **o** teléfono normalizado igual, **o** teléfono que termina en esos dígitos (si son al menos 8).
- Si no: cada palabra (hasta 4) tiene que ser el comienzo del nombre o del apellido del cliente **o de uno de sus participantes** (la comparación de la base ignora mayúsculas y acentos). Buscar "Valen Pérez" encuentra a la mamá de Valentina Pérez.
- Orden: coincidencia exacta de documento primero; después, la ficha modificada más recientemente.

**Edad** (`ageOn(birthDate, date)` en `src/core/dates.ts`): años cumplidos a la fecha del negocio. Un chico nacido el 2019-12-02 tiene 6 años el 2026-12-01 y 7 el 2026-12-02.

### 4.2. Esquema físico

Todas las tablas llevan `id CHAR(26)` (ULID) y las cuatro columnas de auditoría (`auditColumns()`); las que se archivan, `archived_at`. Estados y tipos en `VARCHAR(30)` validados con Zod (D12). Claves foráneas declaradas, con índice y sin borrado en cascada. Las tablas van en `src/core/db/schema/customers.ts` y `src/core/db/schema/consents.ts`. Cada paso genera **su propia migración** (la siguiente libre del directorio `drizzle/`, hoy `0020`) con `npm run db:generate`; los datos fijos (los cuatro documentos legales) entran por migración.

### 4.3. Regla de cobertura (`src/core/consents/coverage.ts`, función pura)

Entrada: el documento (con su vigencia), sus versiones publicadas o retiradas (número y si exigen volver a firmar), las firmas del participante para ese documento (número de versión, fecha, vencimiento, reserva) y, opcionalmente, la reserva para la que se pregunta. Salida, por participante:

| Estado | Cuándo | Cómo se ve |
|---|---|---|
| `not_required` | El documento no tiene ninguna versión publicada | No se muestra nada |
| `covered` | Tiene una firma de la **versión mínima** (la última publicada que exige volver a firmar) **o posterior**, sin vencer, y sin reserva o de la misma reserva por la que se pregunta | Verde: "Firmado hasta el 01/12/2027" (o "Firmado" si no vence) |
| `outdated` | Su mejor firma vigente es de una versión anterior a la mínima | Ámbar: "Hay un texto nuevo para firmar" |
| `expired` | Tenía una firma válida por versión, pero venció | Rojo: "Se venció el 30/11/2026" |
| `missing` | No tiene ninguna firma de ese documento | Rojo: "Falta firmar" |

Ejemplos: versiones 1 (exige) y 2 (corrección menor) → una firma de la 1 cubre. Se publica la 3 (exige) → la firma de la 1 queda `outdated`. Una firma con `booking_id` no cubre otra reserva ni una visita sin reserva. Una firma de `group_waiver` no cubre `jump_waiver`. `expires_at` se fija al firmar (fecha y hora de la firma más la vigencia en días); cambiar la vigencia después **no** cambia las firmas ya hechas.

### 4.4. Huella de la firma (`src/core/consents/hash.ts`)

`content_hash` = SHA-256 (hexadecimal) del JSON canónico (claves ordenadas, sin espacios) de: `documentKind`, `versionId`, `versionNumber`, `versionContentHash`, `signer` (`firstName`, `lastName`, `documentType`, `documentNumber`), `participants` (ordenados por `id`, cada uno con `id`, `firstName`, `lastName`, `birthDate`), `anonymousCount`, `bookingId`, `organizationId`, `channel`, `signedAt` (ISO en UTC con milisegundos) y `signatureImageSha256` (vacío en una aceptación sin firma). Una prueba fija un caso con su huella esperada.

## 5. Plan de cada paso

### C1. Fichas de clientes y familias en recepción (2.1, parte 1)

- **Alcance:** fichas de clientes y participantes, relaciones, búsqueda, alta rápida con los chicos, ficha y aviso de duplicados. **Afuera:** instituciones y facturación (C2), firmas (C4), fusión (C8), importación de Neftis (bloque H).
- **Tablas** (`customers.ts`, una migración):
  - `customers`: `first_name` varchar(80) no nulo; `last_name` varchar(80) no nulo; `document_type` varchar(30) nulo (`dni`, `passport`, `other`); `document_number` varchar(30) nulo (como se escribió); `document_normalized` varchar(30) nulo; `email` varchar(190) nulo; `email_normalized` varchar(190) nulo; `phone` varchar(40) nulo; `phone_normalized` varchar(20) nulo; `birth_date` date nulo; `user_id` char(26) nulo, FK `users`, **único**; `source` varchar(30) no nulo (`reception`, `web`, `import`, `neftis_migration`); `imported_points` int nulo (lo usa el bloque H); `notes` text nulo (hasta 2.000 caracteres, validado en el código); `merged_into_id` char(26) nulo, FK `customers`; `merged_at` datetime(3) nulo; `archived_at`. Índices: (`last_name`, `first_name`), `document_normalized`, `email_normalized`, `phone_normalized`, `merged_into_id`.
  - `participants`: `first_name`, `last_name` varchar(80) no nulos; `birth_date` date nulo (K5); `document_type`, `document_number`, `document_normalized` nulos (como en `customers`); `notes` text nulo; `merged_into_id` (FK `participants`), `merged_at`, `archived_at`. Índices: (`last_name`, `first_name`), `document_normalized`.
  - `customer_participants`: `customer_id` FK, `participant_id` FK, `relationship` varchar(30) (`self`, `parent`, `guardian`, `other`). Único (`customer_id`, `participant_id`); índice `participant_id`. Un cliente tiene como mucho un participante `self`.
- **Núcleo** (`src/core/customers/`): `normalize.ts` (4.1), `search.ts`, `duplicates.ts` (`findPossibleDuplicates`: misma coincidencia de documento, email o teléfono normalizado, sin fusionadas ni archivadas, hasta 5), `service.ts` (crear y editar ficha, agregar, editar y quitar participantes, "También salta").
- **Acciones** (`src/modules/customers/actions/`, todas con `defineAction`):

  | Acción | Permiso | Notas |
  |---|---|---|
  | `searchCustomers` | `customers.view` | Solo lectura. Devuelve nombre, documento, teléfono, cantidad de chicos; **nunca las notas** |
  | `findPossibleDuplicates` | `customers.view` | Se llama al salir de los campos documento, teléfono y email del alta |
  | `createCustomer` | `customers.edit` | Transaccional e idempotente. Cliente, chicos (0 a 10) y "También salta" en una sola transacción |
  | `updateCustomer` | `customers.edit` | Transaccional |
  | `addParticipant`, `updateParticipant` | `customers.edit` | El participante tiene que pertenecer a la familia del cliente indicado |
  | `linkExistingParticipant` | `customers.edit` | Suma un chico ya cargado en otra familia (el segundo responsable). Se elige con el selector de K20 buscando participantes por nombre |
  | `unlinkParticipant` | `customers.edit` | Saca la relación; si el chico queda sin ningún responsable, se archiva (no se borra: puede tener firmas) |
  | `setSelfJumper` | `customers.edit` | Prende o apaga el participante `self`; apagado, se saca la relación (no se borra) |

  **Validaciones:** nombres de 1 a 80 caracteres; email válido; teléfono con al menos 8 dígitos al normalizar; documento según su tipo (4.1); fecha de nacimiento no futura ni anterior a 1900, obligatoria para los participantes; notas hasta 2.000 caracteres; relación de la lista. Para el cliente: nombre, apellido y al menos **uno** de teléfono, email o documento (para poder encontrarlo la próxima vez).
- **Pantallas** (todas mobile first, probadas también a 768 px):
  - `/admin/clientes`: `SearchBar` arriba (con foco al entrar), resultados en `CardList` (nombre, documento, teléfono, "3 chicos"); sin búsqueda, los 20 modificados más recientemente. Botón **"Nuevo cliente"**.
  - `/admin/clientes/nuevo`: un solo formulario, en este orden: responsable (nombre, apellido, documento, teléfono, email, fecha de nacimiento opcional), interruptor "También salta", **chicos** (filas con nombre, apellido y fecha de nacimiento; "Agregar otro chico"; relación "Hijo o hija" por defecto, editable), notas plegadas. Al detectar un posible duplicado aparece arriba una tarjeta "¿Es esta persona?" con nombre, documento y teléfono, y "Abrir su ficha".
  - `/admin/clientes/[id]`: cabecera (nombre, documento, teléfono, email, insignia "Tiene cuenta web"), **Familia** (tarjetas con nombre, edad y, desde C4, estado de la firma; tocar abre la edición), notas, y un menú de acciones. Si la ficha está fusionada, redirige a la que sobrevivió con un aviso. Cada sección que llega después (facturación, consentimientos, comunicaciones, vínculo) se suma en su paso.
  - **Componentes:** mejora de `LookupSelect` (K20). Ninguna pantalla arma su propio buscador.
- **Reglas:** la búsqueda y la ficha son del sistema interno: nunca aparecen en la web pública ni en un lookup. Las notas no salen en la búsqueda ni en las listas (K18).
- **Aceptación:** buscar `30.123.456`, `30123456`, `+54 9 11 2345-6789`, `ana@mail.com` o "pérez" encuentra la ficha; cargar una familia con dos chicos y "También salta" en un solo envío; cargar un DNI repetido muestra "¿Es esta persona?" y deja guardar igual; un segundo responsable se suma a un chico existente; quitar el único responsable archiva al chico.
- **Pruebas:** unitarias de normalización (todos los ejemplos de 4.1 y entradas raras), de la búsqueda (qué camino toma cada entrada) y de `ageOn`; integración de alta con chicos (y una que **corta la transacción a propósito** y comprueba que no quedó nada), duplicados, permisos (sin `customers.view` no se busca; con PIN sí), que la búsqueda no devuelve notas ni fichas fusionadas; e2e a 360 px y 768 px: buscar, cargar una familia nueva y abrir su ficha.
- **Ayuda:** temas "Buscar y cargar un cliente" y "La ficha del cliente y su familia".

### C2. Instituciones y datos de facturación (2.1, parte 2)

- **Tablas** (migración nueva):
  - `organizations`: `name` varchar(150) no nulo; `kind` varchar(30) (`school`, `company`, `other`); `tax_id` varchar(11) nulo (CUIT, solo dígitos); `contact_name` varchar(150) nulo; `contact_email` varchar(190) nulo; `contact_phone` varchar(40) nulo; `responsible_customer_id` char(26) nulo, FK `customers`; `notes` text nulo; `archived_at`. Índice `name`.
  - `billing_profiles`: `customer_id` nulo, FK; `organization_id` nulo, FK; `tax_id` varchar(11) no nulo; `legal_name` varchar(150) no nulo; `vat_condition` varchar(30) (`registered` = Responsable Inscripto, `monotax` = Monotributo, `exempt` = Exento, `final_consumer` = Consumidor final); `fiscal_address` varchar(250) no nulo; `is_default` boolean; `archived_at`. Exactamente uno de `customer_id` u `organization_id`: se valida en el código y, si Drizzle lo permite en MySQL, también con una restricción `CHECK` (a verificar; si no, solo en el código y se anota).
- **Núcleo:** `src/core/customers/cuit.ts` con la validación del CUIT (11 dígitos y dígito verificador módulo 11). Ejemplo válido para las pruebas: `20-12345678-6`; inválido: `20-12345678-0`.
- **Acciones:** `createOrganization`, `updateOrganization`, `archiveOrganization` (`customers.edit`, módulo `groups`); `saveBillingProfile`, `archiveBillingProfile`, `setDefaultBillingProfile` (`customers.edit`; dejar uno por defecto quita la marca a los demás del mismo dueño, en la misma transacción). Hasta 5 datos de facturación por dueño.
- **Lookup** `organizations` (identificador y nombre, sin contacto ni CUIT), con módulo `groups`.
- **Pantallas:** `/admin/clientes/instituciones` (búsqueda y lista) y `/admin/clientes/instituciones/[id]` (datos, responsable elegido con el selector de clientes, datos de facturación). En la ficha del cliente, sección **Facturación** con sus datos y "Agregar datos para factura A".
- **Aceptación:** un CUIT con el dígito mal no se guarda; un cliente con dos datos de facturación tiene uno solo por defecto; con el módulo `groups` apagado no hay instituciones ni en el menú ni en las acciones.
- **Pruebas:** unitarias del CUIT; integración de permisos, de módulo apagado, de "uno solo por defecto" y del dueño único; e2e de cargar datos de facturación en una ficha.
- **Ayuda:** tema "Instituciones y datos de facturación".

### C3. Textos legales versionados (2.3)

- **Tablas** (migración nueva):
  - `legal_documents`: `kind` varchar(30) **único** (`jump_waiver`, `group_waiver`, `web_terms`, `privacy`); `name` varchar(120); `requires_signature` boolean; `validity_days` int nulo (nulo = no vence). La migración carga los cuatro con identificador fijo (como los roles de sistema): "Deslinde de responsabilidad para saltar" (firma, 365 días), "Deslinde para grupos y contingentes" (firma, sin vencimiento), "Términos y condiciones de la web" y "Política de privacidad" (se aceptan, sin vencimiento).
  - `legal_document_versions`: `legal_document_id` FK; `version_number` int; `content` mediumtext (Markdown acotado, hasta 60.000 caracteres); `content_hash` char(64) (se calcula al publicar); `status` varchar(30) (`draft`, `published`, `retired`); `requires_resign` boolean, por defecto verdadero; `change_note` varchar(300) nulo; `published_at` datetime(3) nulo; `published_by` char(26) nulo. Único (`legal_document_id`, `version_number`); índice (`legal_document_id`, `status`).
  - Se suma `legal_document_versions` a `NO_DELETE_TABLES` (K15) y se actualiza `docs/operacion/alta-de-instancia.md`.
- **Acciones** (módulo `consents`):

  | Acción | Permiso | Notas |
  |---|---|---|
  | `saveLegalDraft` | `legal.edit` | Crea el borrador (número = el mayor + 1) o lo actualiza. Valida el Markdown con el esquema de la etapa 1 |
  | `resetLegalDraft` | `legal.edit` | "Volver al texto publicado": copia el texto vigente al borrador (los borradores no se borran: K15) |
  | `publishLegalVersion` | `legal.publish` | Transaccional e idempotente. Elige "exige volver a firmar" (forzado en la primera versión), nota del cambio; la anterior pasa a `retired`; registra en `audit_log`; `invalidatesWebContent: true` |
  | `updateLegalDocument` | `legal.edit` | Nombre y vigencia (1 a 3.650 días o sin vencimiento). Registra en `audit_log` |

- **Pantallas:** `/admin/legales` (una tarjeta por documento: nombre, "Versión 3, vigente desde el 01/12/2026", "Hay un borrador"; el de grupos solo con el módulo `groups`) y `/admin/legales/[id]` con `Tabs`: **Texto** (`RichTextField` sobre el borrador, vista previa y "Publicar"), **Versiones** (número, fecha, quién, si exigió volver a firmar, nota; cada una se abre en solo lectura) y **Ajustes** (nombre y vigencia). El diálogo de publicar pregunta con dos opciones: **"Cambio importante: todos tienen que volver a firmar"** o **"Corrección menor: las firmas anteriores siguen valiendo"**.
- **Páginas públicas** `/terminos` y `/privacidad`: muestran la versión vigente ("Versión 2, vigente desde…"); sin versión publicada, no existen (404) y no aparecen en el pie. Con versión, el pie suma sus enlaces solo. Se suman al sitemap y a las rutas reservadas.
- **Aceptación:** publicar una versión retira la anterior; una versión publicada no se puede editar; un texto con `<script>` o `javascript:` no se guarda; sin `legal.publish` se puede editar el borrador pero no publicar.
- **Pruebas:** unitarias de numeración y de "la primera exige"; integración de publicar (transacción, auditoría, retiro de la anterior, idempotencia), permisos y módulo apagado; e2e de editar, publicar y ver `/terminos`.
- **Ayuda:** tema "Textos legales y versiones".

### C4. Firma y cobertura: núcleo, PDF y firma en la tablet (2.4, parte 1)

- **Herramientas nuevas:** `signature_pad` y `pdf-lib` (K8 y K10). **A verificar:** que `pdf-lib` se empaquete con esbuild en `dist/worker.cjs` sin archivos aparte; si no, se frena y se pregunta.
- **Tablas** (migración nueva):
  - `consent_signatures`: `legal_document_version_id` FK no nulo; `legal_document_id` FK no nulo (copia, para consultar la cobertura); `customer_id` FK no nulo (quien firma); `signer_first_name`, `signer_last_name` varchar(80); `signer_document_type` varchar(30); `signer_document_number` varchar(30) (copias del momento); `organization_id` FK nulo; `booking_id` char(26) nulo, **sin FK hasta la etapa 4**; `anonymous_count` int, por defecto 0; `channel` varchar(30) (`web`, `checkin_tablet`, `group_link`); `signature_data` mediumtext nulo (PNG en base64, **temporal**: K9); `signature_key` varchar(200) nulo; `pdf_key` varchar(200) nulo; `pdf_status` varchar(30) (`pending`, `ready`, `failed`, `not_required`); `emailed_at` datetime(3) nulo; `ip` varchar(64); `user_agent` varchar(500); `content_hash` char(64); `signed_at` datetime(3); `expires_at` datetime(3) nulo. Índices: `customer_id`, (`legal_document_id`, `signed_at`), `booking_id`, `organization_id`.
  - `consent_signature_participants`: `consent_signature_id` FK; `participant_id` FK; `participant_first_name`, `participant_last_name` varchar(80); `participant_birth_date` date nulo (copias del momento). Único (`consent_signature_id`, `participant_id`); índice `participant_id`.
  - Las dos se suman a `NO_DELETE_TABLES`.
- **Núcleo** (`src/core/consents/`): `coverage.ts` (4.3), `hash.ts` (4.4), `signature-image.ts` (decodifica el PNG, hasta 300 KB; ancho de 300 a 2.000 px y alto de 100 a 1.000; vuelve a codificar con `sharp`; rechaza una imagen sin trazo), `pdf.ts`, `service.ts` (`recordSignature`, la única forma de guardar una firma, usada por todos los canales).
- **`recordSignature`** (dentro de la transacción de la acción): verifica que la versión sea **la vigente** de su documento y que el documento se firme; que los participantes (1 a 20, sin repetir) **sean de la familia** del cliente; que el cliente tenga nombre, apellido y documento (si faltan, la acción los recibe y los guarda en la ficha en la misma transacción); calcula `signed_at`, `expires_at` y la huella; inserta la firma con `pdf_status = pending` y sus participantes; **encola** `consents.render-pdf` en la misma transacción (`09`, 2.8.4).
- **Tarea `consents.render-pdf`** (worker): si `pdf_status` ya es `ready`, no hace nada. Si no: sube la imagen a `consents/<id>/signature.png`, arma el PDF y lo sube a `consents/<id>/consent.pdf` (las mismas claves si se repite: no duplica), y en **un solo UPDATE** guarda `signature_key`, `pdf_key`, `pdf_status = ready` y vacía `signature_data`. Si agota los reintentos, `pdf_status = failed` y queda en el registro de errores. Al terminar bien, si hay proveedor de email y el cliente tiene email, encola `consents.email-copy`.
- **PDF** (A4, fuentes estándar): nombre del negocio; nombre del documento y "Versión N, publicada el…"; el texto completo (párrafos, negrita, cursiva y listas); **Firmante** (nombre y documento); **Cubre a** (nombre y fecha de nacimiento de cada participante, o "N saltadores sin identificar"); fecha y hora en la zona del negocio; canal; IP; navegador (recortado); huella; la imagen de la firma; "Página x de y".
- **Copia por email** (K12): `OutgoingEmail` suma `attachments` (nombre y contenido); el proveedor de Resend los manda; el de prueba los registra; el `none` no cambia. Plantilla `consent-copy` ("Te mandamos una copia del consentimiento que firmaste"). La tarea lee el PDF del almacenamiento privado al enviar y marca `emailed_at`.
- **Firma en la tablet** (K13):
  1. En la ficha, en un **puesto enrolado** con operador activo y `consents.collect`, el botón **"Firmar en esta tablet"** abre un diálogo para elegir a quién cubre (por defecto, los que no están `covered`).
  2. `startTabletSigning` (permiso `consents.collect`) arma un **pase de firma** con `signPayload` (`STAFF_SESSION_SECRET`): cliente, participantes, versión, dispositivo, quién lo inició, identificador único y vencimiento a los 15 minutos; lo guarda en una cookie `httpOnly` y **cierra el operador activo del puesto** (mismo mecanismo que "cambiar de operador").
  3. `/firma` (fuera de `/admin`, con el marco nuevo `KioskFrame`: logo y nada más, sin menú ni enlaces) solo funciona con el dispositivo enrolado **y** un pase válido de ese dispositivo. Muestra el texto, a quién cubre, los datos del firmante (completables si faltan), "Leí y acepto", el panel de firma y "Firmar".
  4. `signOnTablet` es una acción `public` con límite de pedidos que **verifica el pase y el dispositivo** antes de todo y usa el identificador del pase como clave de idempotencia (un pase sirve una sola vez). Llama a `recordSignature` con canal `checkin_tablet`; `created_by` es quien inició la firma.
  5. Al terminar o con "Cancelar" (`cancelTabletSigning`): pantalla "Listo. Devolvé la tablet" y botón que lleva a elegir operador con PIN.
  - Con ingreso personal (usuario y contraseña) el botón no aparece: la firma en el local se toma desde un puesto.
- **Acciones:** `startTabletSigning`, `signOnTablet`, `cancelTabletSigning`, `getConsentPdfUrlForStaff` (`customers.view`: devuelve un enlace firmado de 5 minutos; si el PDF no está listo, "Se está generando, probá en un minuto").
- **Pantallas y componentes:** `src/ui/signature-pad.tsx` (ancho completo, 200 px de alto, "Firmá con el dedo", "Borrar"), `src/ui/frames/kiosk-frame.tsx`, sección **Consentimientos** en la ficha (estado por chico con `StatusBadge`, lista de firmas con fecha, versión, a quiénes cubre, canal y "Ver PDF") y el estado en las tarjetas de Familia.
- **Aceptación:** firmar en la tablet deja la firma, sus participantes y el PDF descargable; la tablet vuelve a pedir PIN; un pase vencido, usado, alterado o de otro dispositivo no sirve; no se puede firmar por un chico de otra familia ni una versión vieja; una firma en blanco se rechaza; publicar una versión que exige firmar pasa a "Hay un texto nuevo para firmar".
- **Pruebas:** unitarias de la cobertura (todos los casos de 4.3), de la huella (caso fijo), de la imagen (en blanco, enorme, no PNG) y del PDF (que se arma, que trae la huella, que un emoji no lo rompe); integración: transacción cortada a propósito (no queda firma ni participantes ni tarea), la tarea que se corta **después de subir y antes de guardar** y se repite sin duplicar, el pase (vencido, reutilizado, alterado, de otro dispositivo), pertenencia, email con adjunto con el proveedor de prueba y sin email; e2e en tamaño tablet: firmar desde la ficha en un puesto y volver al PIN.
- **Ayuda:** temas "Tomar la firma en la tablet" y "Estado del consentimiento de cada chico".

### C5. Portal del cliente (2.2)

- **Alcance:** primera entrada, inicio de la cuenta, mi familia, mis datos, facturación y aceptación de términos y privacidad. **Afuera:** firmar desde el celular (C6), comunicaciones (C7), vínculo con una ficha existente (C9) y "Mis reservas" (etapa 4).
- **Primera entrada:** con sesión de cliente y sin ficha propia (`customers.user_id`), `/cuenta` lleva a `/cuenta/completar`: nombre y apellido (se prellenan con el nombre de la cuenta), tipo y número de documento, teléfono (obligatorios), fecha de nacimiento (opcional), interruptor "También salto" y, si hay versiones publicadas de términos o privacidad, la casilla obligatoria "Acepto los [términos] y la [política de privacidad]". `completeProfile` (acceso `customer`, transaccional e idempotente) crea la ficha (`source = web`, email de la cuenta) y guarda cada aceptación como firma sin imagen (`pdf_status = not_required`, canal `web`) con `recordSignature`. Si la cuenta ya tiene ficha, no hace nada.
- **Pertenencia (U3):** cada consulta y acción del portal resuelve **primero** la ficha de la sesión y filtra por ella; los participantes, datos de facturación y firmas se verifican contra esa ficha. Un identificador de otra familia devuelve "no encontrado", igual que uno que no existe.
- **Acciones** (acceso `customer`, límite de pedidos por persona): `completeProfile`, `updateMyProfile` (el email es el de la cuenta y no se edita acá), `addMyParticipant`, `updateMyParticipant`, `unlinkMyParticipant`, `setMySelfJumper`, `saveMyBillingProfile`, `archiveMyBillingProfile`. Mismas validaciones que C1 y C2.
- **Pantallas** (maquetas con la identidad neutra, punto 7 de 2.3; marco de la web pública y columna centrada que ya existe en `/cuenta`):
  - `/cuenta`: saludo, tarjeta **Mi familia** (cada chico con su edad y, desde C6, el estado de la firma), y accesos grandes a Mis datos, Facturación y Cerrar sesión. Pocas cosas por pantalla.
  - `/cuenta/familia`: tarjetas de los chicos, "Agregar un chico" (nombre, apellido, fecha de nacimiento, documento opcional, relación, "Algo que tengamos que saber: alergias, cuidados"), editar y "Quitar de mi familia" con confirmación.
  - `/cuenta/datos` y `/cuenta/facturacion`.
- **Aceptación:** entrar con Google por primera vez pide completar y después muestra la cuenta; cargar dos chicos y verlos; un cliente no puede ver ni editar a los chicos de otro, aunque mande sus identificadores; sin textos publicados no se pide aceptar nada.
- **Pruebas:** integración de pertenencia (cliente A contra los datos de B en **cada** acción), de completar dos veces y de aceptación con y sin textos publicados; e2e a 360 px: entrar, completar, agregar un chico.
- **Ayuda:** preguntas frecuentes nuestras (sección **Cuenta**): "¿Qué datos me piden y para qué?" y "¿Cómo agrego a mis hijos?". El tema interno "La ficha del cliente y su familia" suma que el cliente puede cargarla desde su cuenta.

### C6. Firma desde el celular, mis consentimientos y aviso de versión nueva (2.4, parte 2)

- **`/cuenta/consentimiento`:** elige a quién cubre (por defecto, los chicos que no están `covered`, y el propio cliente si "También salto"), muestra el texto completo, los datos del firmante (si falta el documento, lo pide una sola vez y queda en la ficha), "Leí y acepto", el panel de firma y "Firmar". `signMyConsent` (acceso `customer`, transaccional, idempotente, límite de 10 por minuto) llama a `recordSignature` con canal `web`. Al terminar: "Listo, quedaron cubiertos…" con el estado de cada chico.
- **`/cuenta/consentimientos`:** historial (fecha, documento y versión, a quiénes cubre) con "Descargar PDF" (`getMyConsentPdfUrl`, acceso `customer`: solo firmas de su propia ficha).
- **Aviso de versión nueva:** en `/cuenta`, si algún chico está `missing`, `outdated` o `expired`, una franja arriba con el motivo y "Firmar". Al publicar una versión que exige volver a firmar, **solo si hay proveedor de email**, `publishLegalVersion` encola en la misma transacción `consents.notify-new-version`, que recorre por tandas a los clientes con alguna firma vigente de una versión anterior y les encola la plantilla `consent-new-version` (con el enlace a `/cuenta/consentimiento`).
- **Aceptación:** firmar desde el celular por dos chicos los deja cubiertos y el PDF se descarga; publicar una versión que exige firmar muestra la franja; un cliente no descarga el PDF de otro.
- **Pruebas:** integración de pertenencia en firmar y descargar, del aviso (se encola solo con email y solo a quien corresponde); e2e a 360 px de firmar con el dedo (el panel se prueba dibujando con el mouse de Playwright) y ver el estado.
- **Ayuda:** sección **Consentimiento** de las preguntas frecuentes nuestras (módulo `consents`): "¿Qué es el consentimiento y quién lo firma?", "¿Cómo lo firmo desde el celular?", "¿Cada cuánto hay que volver a firmarlo?" (con el marcador nuevo `{{consentValidity}}`, que sale de la vigencia del deslinde para saltar: "una vez por año", "cada N días" o "solo cuando cambia el texto") y "¿Dónde veo lo que firmé?".

### C7. Opt-in de marketing y consentimiento de datos (2.5)

- **Tabla** `marketing_consents` (migración nueva, en `NO_DELETE_TABLES`): `customer_id` FK; `channel` varchar(30) (`email`, `whatsapp`); `action` varchar(30) (`opt_in`, `opt_out`); `text_shown` varchar(500); `source` varchar(30) (`signup`, `portal`, `reception`, `import`). Índice (`customer_id`, `channel`, `created_at`). El estado actual es la última fila de cada canal; sin filas, no aceptó.
- **Núcleo** (`src/core/customers/marketing.ts`): textos en el código con el nombre del negocio ("Quiero recibir novedades y promociones de {negocio} por email" y "… por WhatsApp"); `recordMarketingChoice` **solo agrega una fila si el estado cambia**.
- **Dónde:** dos casillas sin tildar en `/cuenta/completar`; `/cuenta/comunicaciones` con dos interruptores; sección **Comunicaciones** en la ficha del cliente (interruptores con `customers.edit`, origen `reception`, y el historial: fecha, canal, acción, origen y quién).
- **Nueva aceptación de privacidad o términos:** si se publica una versión de `privacy` o `web_terms` que exige volver a aceptar, el cliente que entra a su cuenta pasa antes por `/cuenta/aceptar` ("Actualizamos…", con el texto y "Acepto"), una sola vez. `acceptMyLegalTexts` (acceso `customer`) guarda la aceptación con `recordSignature`.
- **Aceptación:** prender y apagar deja dos filas con el texto mostrado; repetir el mismo estado no agrega filas; recepción lo cambia desde la ficha; una versión nueva de privacidad que exige aceptar pide aceptarla antes de entrar.
- **Pruebas:** unitarias de "solo si cambia"; integración de pertenencia, permisos e historial; e2e de prender el opt-in desde la cuenta.
- **Ayuda:** pregunta frecuente nuestra "¿Cómo dejo de recibir promociones?"; el tema "La ficha del cliente y su familia" suma la sección Comunicaciones.

### C8. Fusión de fichas y de participantes duplicados (2.6, parte 2)

- **Núcleo** (`src/core/customers/merge.ts`):
  - `CUSTOMER_REFERENCES` y `PARTICIPANT_REFERENCES`: lista de (tabla, columna) que apuntan a una ficha o a un participante. Hoy: `customer_participants`, `billing_profiles`, `organizations.responsible_customer_id`, `consent_signatures.customer_id`, `marketing_consents`, `customer_link_requests` (C9: `customer_id` y `requester_customer_id`) y `consent_signature_participants.participant_id`. **Prueba estructural:** recorre el esquema de Drizzle y falla si una clave foránea a `customers.id` o a `participants.id` no está en la lista (las etapas siguientes suman sus tablas: reservas, ventas…).
  - `mergeCustomers(tx, survivorId, discardedId)`: bloquea las dos filas **en orden de identificador**; rechaza si son la misma, si alguna ya está fusionada o si **las dos tienen cuenta web**; si solo la descartada tiene cuenta, la cuenta pasa a la que sobrevive (primero se vacía en la descartada, por la clave única); los campos vacíos de la que sobrevive se completan con los de la otra; las notas se juntan ("— de la ficha unida: …"); se actualizan todas las referencias (en `customer_participants`, si las dos tenían al mismo chico, queda una sola relación; en facturación, conserva su "por defecto" la que sobrevive); la descartada queda con `merged_into_id`, `merged_at` y `archived_at`. Registra en `audit_log` qué se movió (identificadores y cantidades, **nunca las notas**).
  - `mergeParticipants(tx, survivorId, discardedId)`: solo si comparten al menos un responsable; mueve relaciones y participaciones en firmas (sin repetir), completa campos vacíos y marca la descartada. Las firmas guardan su copia del nombre, así que la evidencia no cambia.
- **Acciones:** `mergePreview` (`customers.view`: las dos fichas lado a lado y qué se mueve: chicos, firmas, facturación, cuenta), `mergeCustomers` y `mergeParticipants` (`customers.merge`, transaccionales e idempotentes, sin PIN: se hacen con ingreso personal).
- **Pantallas:** en la ficha, "Unir con otra ficha" → selector de clientes (K20) → vista previa con "¿Cuál queda?" (por defecto, la que tiene cuenta web o, si ninguna, la más antigua) → confirmación con `ConfirmDialog`. En Familia, cuando dos chicos tienen el mismo nombre y apellido, o el mismo nombre y la misma fecha de nacimiento, aparece "¿Son la misma persona? Unir"; además, cada chico tiene "Unir con…" para elegir a otro de la misma familia.
- **Aceptación:** unir dos fichas deja una con los chicos, firmas y facturación de las dos; la descartada redirige a la otra; dos fichas con cuenta no se unen; la cobertura de un chico fusionado suma las firmas de los dos.
- **Pruebas:** integración con la transacción **cortada a propósito** a mitad de la fusión (no cambia nada), dos fusiones cruzadas a la vez (sin bloqueo eterno), cuenta web que se mueve, referencias completas (prueba estructural), permisos y auditoría; e2e de unir dos fichas.
- **Ayuda:** tema "Unir fichas duplicadas".

### C9. Vincular una cuenta nueva con una ficha existente (2.6, parte 1)

- **Tabla** `customer_link_requests` (migración nueva): `user_id` FK `users`; `customer_id` FK (la ficha existente encontrada); `requester_customer_id` FK nulo (la ficha que creó la cuenta en C5); `method` varchar(30) (`email_match`, `email_code`, `reception`); `status` varchar(30) (`pending`, `verified`, `rejected`, `expired`); `code_hash` varchar(200) nulo (mismo hash que el PIN, `crypto.scrypt`); `code_expires_at` datetime(3) nulo; `attempts` int, por defecto 0; `resolved_at` datetime(3) nulo; `resolved_by` char(26) nulo. Índices (`customer_id`, `status`) y (`user_id`, `status`).
- **Caminos** (`14`, 2.2, ya corregida con el punto 3 de 2.3):
  1. **Email coincidente:** antes de `/cuenta/completar`, si hay **exactamente una** ficha sin cuenta, sin fusionar, con el mismo email normalizado que el email **verificado** de la cuenta, se muestra "Encontramos tus datos" y `claimByEmail` (acceso `customer`, transaccional) vuelve a comprobarlo, pone `user_id`, guarda el pedido como `verified` (`email_match`) y registra en `audit_log`. Con dos o más fichas con ese email, no se vincula solo: sigue al formulario.
  2. **Por documento:** `completeProfile` crea la ficha nueva como siempre y, en la misma transacción, busca otra ficha sin cuenta y sin fusionar con el mismo documento normalizado. Si existe y tiene email **y hay proveedor de email**: pedido `email_code` con un código de 6 dígitos (10 minutos, 5 intentos) y se encola la plantilla `link-code` **al email de la ficha encontrada**. Si existe sin email, o no hay proveedor: pedido `reception`. Si no existe: nada.
  3. **Siempre la misma pantalla:** después de completar, `/cuenta/vincular` dice "Si ya tenías datos con nosotros con ese documento, te mandamos un código al email que figura en ellos. Escribilo acá para traer tus datos y los de tus chicos. ¿No te llegó o ya no usás ese email? En tu próxima visita, pedí en recepción que vinculen tu cuenta mostrando tu documento", con el campo del código y "Seguir a mi cuenta". Se ve igual haya o no ficha (no confirma si un documento existe). Desde la cuenta, "Ya era cliente: traer mis datos" permite probar con otro documento (hasta 3 documentos por cuenta cada 24 horas; hasta 3 códigos por ficha encontrada cada 24 horas).
  4. **Código:** `verifyLinkCode` (acceso `customer`, límite de pedidos): con el código correcto, el pedido pasa a `verified` y se **fusiona la ficha nueva en la existente** (sobrevive la existente, que tiene la historia y los chicos; la cuenta pasa a ella) con `mergeCustomers`. Con 5 errores, `expired`. El mensaje de error es siempre "El código no es correcto o venció".
  5. **Recepción:** en la ficha existente, una tarjeta "Pedido para vincular una cuenta web: (email de la cuenta), del (fecha)" con **"Aprobar (mostró su documento)"** y "Rechazar". `approveLinkRequest` (`customers.link_approve`, **siempre pide el PIN**: queda a nombre de quien lo aprobó) fusiona igual que el código; `rejectLinkRequest` lo rechaza. La lista de clientes suma el filtro "Con vínculo pendiente" (`ListFilters`).
- **Reglas:** hasta que el pedido no está `verified`, la cuenta **no ve nada** de la ficha existente; nunca se crea un pedido hacia una ficha que ya tiene cuenta; si la ficha existente consigue cuenta mientras tanto, aprobar falla con un mensaje claro. El portal muestra "Tu pedido para traer tus datos está pendiente: se confirma en recepción" mientras haya uno pendiente.
- **Aceptación:** una cuenta con el mismo email que una ficha la toma sola; con el documento y el código correcto, la cuenta ve a los chicos de la ficha vieja; sin email, recepción lo aprueba con PIN; la pantalla es igual con documento existente o inexistente.
- **Pruebas:** integración de cada camino, de que **la respuesta es idéntica** con y sin ficha, de que antes de verificar no se ve ningún dato, de los límites (documentos, códigos, intentos), del código hasheado, de la fusión al verificar (y cortada a propósito), y de aprobar con PIN fuera de un puesto (no se puede); e2e: entrar con una cuenta nueva, poner un documento existente y aprobar en recepción.
- **Ayuda:** tema "Vincular la cuenta web de un cliente"; pregunta frecuente nuestra (sección Cuenta) "Ya era cliente: ¿cómo recupero mis datos y los de mis hijos?".

### C10. Cierre

Revisión de seguridad **del código nuevo** (`14`, secciones 2.1, 2.2, 3 y 4), con foco en: pertenencia en **cada** acción y consulta del portal; que ninguna búsqueda, lookup o pantalla pública exponga datos de clientes o menores; el vínculo por documento (mensaje idéntico, límites, código hasheado, nada visible antes de verificar); el pase de firma de la tablet (vencimiento, un solo uso, atado al dispositivo, vista cerrada); el almacenamiento privado (firmas y PDF solo con enlace firmado después de autorizar); la huella; `NO_DELETE_TABLES` aplicada; la fusión (bloqueos, auditoría sin notas). Recorrido de todas las pantallas nuevas a 360 px y 768 px. **La suite completa la corre el usuario** al cerrar (como en la etapa 1); durante la ejecución, cada paso corre las pruebas de lo que toca, más lint, tipos, formato y `db:check`. Registro del cierre en este documento, con los tiempos de cada paso.

**Documentos que se actualizan al cerrar** (o en el paso que corresponda): `09` (columnas físicas que difieran del modelo, anotadas en cada paso), `14` (un estado de la etapa 2 como el 7.b; la sección 2.2 ya se corrigió), `15` (si un permiso cambió al ejecutar; el catálogo de la etapa ya está en la sección 7), `17` (3.3, preguntas cargadas), `docs/operacion/alta-de-instancia.md` (`NO_DELETE_TABLES`, en el paso C3), `10` y `CLAUDE.md` (estado).

> **Registro del cierre (2026-12-02).**
>
> - **Qué se entregó:** los diez pasos (C1 a C10), un commit y una rama por paso, siete migraciones (`0020` a `0026`), siete permisos (sección 3.1), 9 temas de ayuda nuevos (32 en total) y 9 preguntas frecuentes nuestras nuevas.
> - **Revisión de seguridad hecha:** `etapa-2-revision-de-seguridad.md` (3 hallazgos corregidos con su prueba; 10 riesgos aceptados o pendientes, entre ellos uno que viene de la etapa 0: el usuario de base de la app no ve las tablas nuevas hasta repetir su paso del alta).
> - **Pruebas:** cada paso corrió las suyas (unitarias, de integración y de punta a punta a 360 y 768 px) más lint, tipos, formato y `db:check`. Al cerrar: todas las unitarias y estructurales (436) y las de punta a punta de la etapa 2 junto con las del personal y la web, en celular y en escritorio (35 y 35). **La suite completa la corre el usuario.** En C4 se corrieron además todas las de punta a punta (38 en celular y 38 en escritorio) para encontrar el problema del límite de ingresos.
> - **Node:** los chequeos de C1 a C3 corrieron con la Node 22 que tenía la terminal por defecto; desde C4, con Node 26 (la del proyecto). Las de punta a punta completas de C4 ya cubrieron C1 a C3 con Node 26.
> - **Tiempos (calibración):** commits de los pasos de 11:53 (C1) a 12:44 (C9), más el cierre; incluye esperas de compilación de las pruebas de punta a punta. Como en las etapas anteriores, no se abre por tamaño sin las horas del usuario.
>
> - **Corrección después del cierre (2026-12-02):** al correr el usuario la suite completa de integración fallaron las pruebas de `tests/integration/staff.test.ts` que tenían escrita a mano la lista de permisos por defecto de las etapas 0 y 1 (no se habían actualizado con los siete permisos de la etapa 2). Se actualizaron; después, dos corridas completas seguidas dieron 456 de 456.
>
> **Lo que cambió respecto del plan al ejecutar (todo dentro de lo aprobado, salvo lo marcado "a confirmar"):**
>
> - **C1:** `businessTimeZone` pasó al núcleo (la usan clientes y web). `LookupSelect` suma la búsqueda propia y un dato extra para reconocer cada opción (K20). La lista de clientes es un buscador en la dirección (`?buscar=`), armada en el servidor con permiso.
> - **C2:** `defineAction` acepta un **módulo propio de la acción** (instituciones exigen "Grupos" aunque el permiso sea `customers.edit`). La restricción `CHECK` de "un solo dueño" funciona en MySQL y quedó en la base. Nueva prueba estructural: un componente de cliente no puede importar código del servidor (lo reprodujo un error de compilación de este paso).
> - **C3:** las pruebas conservan los cuatro textos fijos entre casos (como los roles). `NO_DELETE_TABLES` se aplica con el mismo mecanismo tabla por tabla que la auditoría.
> - **C4:** dos claves foráneas tienen **nombre propio** (las automáticas superaban los 64 caracteres de MySQL); nueva prueba estructural de largo de nombres. La pantalla `/firma` mantiene montado su componente para no perder el "¡Listo!" cuando el servidor la vuelve a dibujar sin pase. Las pruebas de punta a punta **reutilizan la sesión del superadmin** dentro de una corrida (el recorrido completo superaba el límite de 10 ingresos cada 15 minutos).
> - **C5:** la sección Familia y la de Facturación reciben sus operaciones (`FamilyApi`, `BillingApi`): el mismo componente en el sistema interno y en el portal. El navegador del pedido llega por el runtime de las acciones. "Completá tus datos" tiene "Cerrar sesión".
> - **C7:** `/cuenta/aceptar` pide aceptar a quien **no tiene una aceptación de la versión mínima**, lo que incluye a quien nunca aceptó (por ejemplo, una ficha creada en recepción que después tuvo cuenta). **A confirmar** si se quiere solo para versiones nuevas.
> - **C8:** el commit quedó por error directo en `develop`; se corrigió en local (rama propia y merge, como los demás) antes de seguir.
> - **C9:** el portal **no muestra "tu pedido está pendiente"** (lo pedía el plan): confirmaría que había una ficha con ese documento, contra el punto 3 aceptado. **A confirmar.** Nuevo componente único `ApprovalDialog` para el PIN en el momento (no existía una pantalla para eso). "Encontramos tus datos" (mismo email) aparece en "Completá tus datos".
> - **C10:** se corrigió el canal lateral de tiempo del vínculo (S1). Dos arreglos de celular que aparecieron al correr todo junto: la barra de abajo recorta las etiquetas largas ("Instituciones") y el título de una pantalla corta un nombre largo sin espacios; los dos ensanchaban la pantalla y la prueba de "todas las pantallas sin desborde" suma ese control y las pantallas nuevas. Se arregló una prueba de la etapa 1 que fallaba de vez en cuando también con el código de la etapa 1 (esperaba "Sin publicar" sin `exact` y coincidía con "Con cambios sin publicar").

## 6. Qué queda afuera de la etapa 2

- **Enlace de firma del contingente** (bloque F) y **firma por saltadores sin identificar** (check-in, bloque A): las columnas y la regla de cobertura quedan listas (punto 1 de 2.3).
- **"Mis reservas"** del portal (etapa 4).
- **Importación de clientes de Neftis** (bloque H): la columna `imported_points` y el origen `neftis_migration` quedan listos.
- **Baja y anonimización** de un cliente que lo pide (`14`, sección 4): espera los plazos del abogado (`18`, 6.5).
- **Recordatorio de vencimiento** del consentimiento por email: se suma con los avisos de la etapa 4 (tarea 4.9).
- **Baja con un toque** en los emails de marketing: llega con el primer email de marketing (CRM).
- **Cambiar el email de la cuenta** desde el portal.
- **Fusión automática** de duplicados: siempre la decide una persona.

## 7. Confirmado por el usuario (2026-12-02)

1. **Las propuestas K1 a K20** de la sección 2.2.
2. **Los siete puntos de la sección 2.3**: el 1 (firma grupal y anónima con sus bloques) y el 3 (no mostrar el email enmascarado, ya corregido en `14`) uno por uno; el 2, el 4 (adelantar la firma en la tablet), el 5, el 6 y el 7 junto con el resto del plan.
3. **El orden de la sección 3**, completo (C1 a C10), sin dejar el portal para después.
4. **La estimación de `10` se mantiene** (3 L, 2 M y 1 S, ≈ 1,7 semanas); la firma en la tablet (K13) entra en el margen de la tarea 2.4.

Las decisiones de este plan se pasaron a los documentos que corresponden: herramientas a `02` (5.c), permisos a `15` (7), textos legales y tablas que no se borran a `09` (1 y 5.2), y la decisión a `00` (3).
