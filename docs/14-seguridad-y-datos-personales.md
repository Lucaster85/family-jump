# Seguridad y datos personales

> Sale de la revisión general del 2026-11-14. Las reglas de este documento fueron **propuestas por Claude y aceptadas por el usuario** ese día, salvo lo marcado como "a validar" (abogado o contador) o "a confirmar".
>
> Contexto: la app es pública en internet, guarda **datos de menores**, firma consentimientos, cobra y factura. Se ejecuta con Claude Sonnet, así que estas reglas tienen que estar escritas y verificarse en cada etapa (sección 10).

## 1. Principios

1. **La interfaz no es seguridad.** Ocultar un menú o apagar un módulo no protege nada: cada acción se valida en el servidor.
2. **Mínimo dato, mínimo acceso.** Cada rol ve solo lo que necesita; los archivos privados nunca tienen URL pública.
3. **Verificar antes de mostrar.** Ningún dato de un cliente o de un menor se muestra a alguien que no probó ser quien dice.
4. **El dinero y la auditoría solo se agregan.** No se editan ni se borran, tampoco desde la base.
5. **Lo que viene de afuera no se cree.** Avisos de pago, formularios, archivos subidos y texto del CMS se validan siempre.

## 2. Identidad y acceso

### 2.1. Clientes (usuario externo)

**Decidido por el usuario (2026-11-14):**
- El camino principal es **"Continuar con Google"**: un toque, sin crear usuario ni contraseña.
- Quien no tiene cuenta de Google **crea su usuario** con email y contraseña. El email se verifica con un código antes de dar acceso a datos.

Reglas:
- Una cuenta de cliente **nunca** da acceso al sistema interno. El acceso interno depende de tener una ficha de personal (`staff_members`) creada por invitación, no del email.
- **No hay vinculación automática por email entre un cliente y un usuario del personal.** Si alguien se registra con Google usando el email de un empleado, obtiene una cuenta de cliente y nada más.
- El portal autoriza **por pertenencia**: cada consulta filtra por el cliente de la sesión. Un ULID o un código de reserva no dan acceso por sí solos.

### 2.2. Clientes que ya existen en el sistema (migrados de Neftis o cargados en recepción)

**Decidido por el usuario (2026-11-14):** los clientes migrados **vuelven a crear su usuario**, pero tienen que poder **vincularlo a su DNI ya cargado** para no volver a cargar sus datos ni los de sus hijos.

El DNI no es un dato secreto: si alcanzara con escribirlo, cualquiera podría ver los hijos y las fechas de nacimiento de otra familia. Por eso el vínculo se hace así (propuesta de Claude, **confirmada por el usuario el 2026-11-14**):

| Caso | Qué pasa |
|---|---|
| El email verificado de la cuenta nueva **coincide** con el de una ficha existente | Se vincula solo, sin preguntar nada |
| No coincide, y el cliente ingresa su **DNI** y hay una ficha con ese DNI | Se manda un **código al email que figura en la ficha**, **sin mostrar ese email, ni siquiera enmascarado**. Con el código, se vincula |
| Hay ficha con ese DNI pero no tiene email, o el cliente ya no lo usa | El vínculo queda **pendiente** y se confirma **en recepción** en la próxima visita, mostrando el DNI: el personal lo aprueba con un toque. Mientras tanto, el cliente reserva normalmente con su cuenta nueva |
| No hay ficha con ese DNI | Sigue como cliente nuevo |

- El mensaje al cliente es siempre el mismo, haya o no una ficha con ese DNI, para no confirmar si un DNI existe: "Si tenemos datos con ese documento, te mandamos un código al email que figura en ellos", con el campo para escribir el código y la salida "Pedilo en recepción" para quien no lo recibe o ya no usa ese email.
- **No se muestra el email de la ficha, ni siquiera enmascarado** (`ma•••@gmail.com`), **decidido por el usuario el 2026-12-02**. Mostrarlo confirmaría que el DNI existe y dejaría ver a quién pertenece la ficha. Esto corrige la versión anterior de esta sección, que pedía mostrarlo enmascarado y se contradecía con el punto anterior (`etapas/etapa-2-clientes-y-consentimientos.md`, sección 2.3, punto 3).
- Hasta que el vínculo no está verificado, **no se muestra ningún dato** de la ficha existente.
- Al vincular, se fusionan las fichas (ver `09`, sección 5.1) y queda registrado en la auditoría.
- El mismo mecanismo sirve para quien fue cargado en recepción sin cuenta y después se registra en la web.

### 2.3. Personal

- **Dos formas de estar adentro** (decidido el 2026-11-14):
  - **Ingreso personal:** cada administrador entra con su usuario y contraseña, en su propio dispositivo, y ahí ve reportes, configuración y datos sensibles.
  - **Puesto del local:** el dispositivo enrolado funciona como el "usuario genérico del local". Muestra **solo lo necesario para operar**, y quien hace cada cosa se identifica con su PIN, aunque no sea quien venía operando (por ejemplo, para abrir una caja).
- **Admin, encargado y cualquier rol con acceso a configuración, reportes o dinero:** usuario y contraseña, con **segundo factor obligatorio** para admin y superadmin.
- **Alta del personal sin email:** mientras no haya servicio de email, quien crea a una persona obtiene una contraseña temporal para dársela en mano, y la persona la cambia en su primer ingreso.
- **PIN solo en dispositivos enrolados.** Un PIN de 4 dígitos tiene 10.000 combinaciones y la app es pública, así que el PIN **no es un inicio de sesión**: sirve para elegir quién opera dentro de un dispositivo que ya fue autorizado.
  - Un encargado o admin **enrola** la tablet o la PC con su usuario y contraseña; el dispositivo queda con una credencial propia, revocable.
  - En el dispositivo enrolado, el operador toca su nombre e ingresa su PIN.
  - **Bloqueo por intentos** (por persona y por dispositivo) y **cierre por inactividad**.
  - Fuera de un dispositivo enrolado, el PIN no sirve para nada.
- **Firma del cliente en la tablet de recepción:** se muestra en una vista cerrada, desde la que no se puede navegar al resto del sistema.
- Roles, permisos, jerarquía y autorización en el momento: ver `15-roles-y-permisos.md`.

### 2.4. Superadmin (nosotros)

- Se crea al arrancar, con un email y una contraseña puestos en **variables de entorno** (decidido el 2026-11-14), solo si todavía no existe ninguno. Es quien crea a cada usuario con su rol. En su primer ingreso cambia la contraseña y configura el segundo factor (aprobado).
- Segundo factor obligatorio. Cada acceso queda en la auditoría de esa instancia.
- Cada instancia tiene **sus propios secretos** (clave de sesión, clave de firma): una sesión o un código de una instancia no vale en otra. El script de alta los genera.
- Tener acceso a los datos de los clientes de nuestros clientes pide un **contrato de tratamiento de datos** (sección 11).

## 3. Autorización

- **Toda acción del servidor valida permiso y módulo** con un helper único (`authorize(permiso)`). No se confía solo en el middleware de Next ni en lo que la interfaz muestra.
- Una prueba automática recorre las acciones y falla si alguna no declara su permiso.
- **Excepción: los lookups** (decidido el 2026-11-14). Son consultas livianas para llenar selectores y **no piden permiso**, para no obligar a darle a alguien el permiso de administrar una entidad solo para elegirla en una lista. Resguardos (aprobados): exigen sesión del personal, devuelven solo identificador y nombre, y nunca exponen clientes, menores ni montos.
- **Módulo apagado = rutas, acciones y tareas bloqueadas**, no solo menús ocultos.
- **Códigos al portador** (gift cards, links de invitación, token del QR de mesa, link de firma de contingente): alta entropía, límite de intentos y vencimiento. El link de invitación de un cumpleaños vence después del evento y no muestra datos de otros invitados.
- **QR de reserva:** lleva un código opaco que se busca en el servidor, sin datos personales. (El QR firmado para validar sin conexión queda para cuando haga falta trabajar sin internet; ver `13`.)
- **QR de mesa (entrega 2):** como es fijo, cualquiera con una foto podría mandar pedidos a cocina. Los pedidos por QR exigen que el personal haya abierto la mesa.

## 4. Datos personales y de menores

- **Autocompletado:** en recepción, el personal busca por documento, teléfono o email. En la **web pública no se autocompleta nada sin sesión verificada**.
- **Dos espacios de almacenamiento separados:**
  - *Público:* medios de la web.
  - *Privado:* firmas, PDF de consentimientos, archivos de importación, adjuntos de incidentes. Solo se accede con links firmados de corta duración.
- **Archivos de importación** (contingentes, exportación de Neftis): se borran al terminar; el informe de errores no guarda filas completas. La exportación de Neftis **nunca se sube al repositorio**.
- **Ambiente de test:** nunca datos reales sin anonimizar; credenciales de prueba de Mercado Pago y homologación de ARCA; los emails y mensajes se desvían a una casilla de prueba; cerrado con contraseña y sin indexar.
- **Notas libres** de clientes y participantes: pueden terminar con datos de salud ("alérgico", "epilepsia"), que son datos sensibles. Visibles solo para quien los necesita en el ingreso.
- **Fotos subidas al CMS:** se re-codifican, lo que quita la ubicación GPS y demás metadatos.
- **Evidencia de la firma:** además de imagen, IP, navegador y hash, se genera un **PDF del texto firmado** y se le **manda una copia por email al firmante**. Es evidencia fuera de nuestra base. (Depende del servicio de email, que todavía no está contratado: ver `18`, sección 9.)
- **Baja y conservación:** un procedimiento para anonimizar a un cliente y sus participantes que lo pidan, conservando lo fiscal y los consentimientos firmados durante el plazo que defina el abogado (sección 11).
- **Opt-in de marketing:** queda registrado cuándo, por qué canal y con qué texto se aceptó, y cada envío tiene baja con un toque.

## 5. Pagos (Mercado Pago)

- **Validar la firma** de cada aviso y **consultar el pago a la API** antes de actuar; el contenido del aviso no se toma como verdad.
- Verificar que **monto y referencia** coinciden con la venta. Los precios y las promos se calculan siempre en el servidor.
- **Procesamiento idempotente** (ya previsto en `09`, sección 2.5).
- **Pago que llega después de vencida la retención:** si la franja sigue libre, se confirma; si se revendió, se devuelve automáticamente y se avisa al cliente.
- La preferencia de pago **vence junto con la retención** (15 minutos) y **excluye medios en efectivo** (acreditan en días).
- Estados que faltaban: **contracargo** y devolución hecha desde el panel de Mercado Pago (llega por aviso y hay que reflejarla).
- **Conciliación diaria** automática entre nuestros pagos y los de Mercado Pago, con alerta de diferencias.

## 6. Facturación (ARCA)

- Certificado y clave privada en variables de entorno, **en base64**, nunca en la imagen ni en el repositorio; al arrancar se comprueba que la clave corresponda al certificado y que no esté vencido; **alerta antes del vencimiento**. Quien ejecuta nunca lee ni copia la clave privada.
- El **ambiente** de ARCA va por variable de entorno, junto con su certificado; sin ella, la facturación queda apagada. El ambiente de test nunca apunta a producción.
- El **ticket de acceso** a ARCA es una credencial: se guarda cifrado, no se muestra y no se registra. El pedido y la respuesta que se guardan en cada comprobante no lo incluyen.
- Lo emitido en homologación lleva la marca "sin validez fiscal".
- El cifrado más débil que exige ARCA se habilita **solo para las llamadas a ARCA**, nunca para toda la app.
- La emisión se **serializa por punto de venta y tipo de comprobante**. Ante un corte se consulta a ARCA por el número reservado, nunca se reintenta a ciegas (`04`, sección 10.2).
- El emisor (CUIT, condición fiscal) lo edita solo el superadmin: está atado al certificado.
- El reporte de lo **cobrado sin factura** tiene permiso propio (ver `15`).

## 7. Web pública y CMS

- **Texto enriquecido saneado** con lista de etiquetas permitidas; links sin `javascript:`.
- **Videos** de YouTube o Vimeo solo por identificador; no se aceptan `iframe` ni HTML libre.
- **Subidas:** tipo validado por contenido, límite de peso, imágenes re-codificadas, sin SVG.
- **Píxel de Meta y Analytics:** se cargan solo por identificador, no como código libre. Con aviso de cookies.
- **Vista previa de borradores:** exige sesión.
- **Formulario de consulta:** captcha y límite de envíos.

### 7.b. Estado de la etapa 1 (2026-12-01)

Todo lo de esta sección está implementado y probado; el detalle de la revisión está en `etapas/etapa-1-revision-de-seguridad.md`. Dos precisiones:

- **Formulario de consulta:** guarda el mensaje en la base (`contact_inquiries`), **sin la dirección IP**, y se lee solo con el permiso de la web. Son datos personales de quien escribió: la persona del local los **borra de la bandeja** (se borran de verdad, no se archivan) y conviene definir un plazo de conservación.
- **Píxel de Meta y Analytics:** **no se construyeron** en la etapa 1; siguen pendientes junto con el aviso de cookies.

### 7.c. Estado de la etapa 2 (2026-12-02)

Lo de las secciones 2.1, 2.2, 3 y 4 que toca a clientes, familias y consentimientos está implementado y probado; el detalle está en `etapas/etapa-2-revision-de-seguridad.md`. Precisiones:

- **Vínculo por documento (2.2):** además de dar siempre el mismo mensaje, el servidor tarda lo mismo haya o no una ficha con ese documento (el hash del código se calcula siempre). El portal no muestra que hay un pedido pendiente, por la misma razón (a confirmar).
- **Evidencia que no se borra:** versiones de textos legales, firmas, a quiénes cubren y opt-in de marketing (`NO_DELETE_TABLES`); se modifican, pero no se borran.
- **Pendiente de infraestructura (viene de la etapa 0):** el usuario de base de la app no ve las tablas que agrega una migración posterior hasta repetir su paso del alta (`operacion/despliegue.md`, paso 6). Hay que decidir cómo resolverlo de fondo.
- **Baja y anonimización** de un cliente (sección 4) sigue sin construir: espera los plazos del abogado.

### 7.d. Estado de la etapa 3 (2026-12-05)

Lo de las secciones 3, 5 y 7 que toca al catálogo, los precios, las promociones y sus bloques de la web está implementado y probado; el detalle está en `etapas/etapa-3-revision-de-seguridad.md`. Precisiones:

- **Precios en el servidor (sección 5):** todo precio y todo descuento sale de un único punto de entrada (`quoteCart`), que usan "Probar precios" y, desde la etapa 4, la reserva y la caja. Una prueba estructural impide que otro código use el motor.
- **Bloques públicos:** muestran solo datos públicos (nombre, descripción corta, imagen, precios, nombres de reglas y la etiqueta de la promo); nunca código interno, IVA, canales ni identificadores.
- **Evidencia que no se borra:** el historial de precios (`product_price_history`) se suma a `NO_DELETE_TABLES`. Las promociones dejan cada cambio en `audit_log`.
- **Pendiente de infraestructura (viene de la etapa 0):** las diez tablas nuevas necesitan repetir el paso del usuario de la app después del despliegue.

### 7.e. Estado de la etapa 4 (2026-12-08)

Lo de las secciones 2.1, 3, 4, 5 y 9 que toca a las reservas, el aforo y las ventas está implementado y probado; el detalle y los riesgos aceptados están en `etapas/etapa-4-revision-de-seguridad.md`. Precisiones:

- **Pertenencia:** el portal, la pantalla final y el pago simulado solo muestran reservas del cliente de la sesión; el código de reserva no da acceso por sí solo.
- **Abuso de retenciones:** cuenta obligatoria, captcha, límites por IP y por cliente, tope de personas y de retenciones sin pagar. Sin captcha configurado, en producción la reserva online no se ofrece.
- **Dinero:** `sales`, `sale_items`, `sale_discounts` y `payments` solo se agregan; `bookings`, `booking_items` y `payment_intents` no se borran.
- **Lo que ve el cliente:** el motivo de una cancelación o de un cierre (la pantalla lo avisa al escribirlo); nunca las notas internas.
- **Pendiente de infraestructura (viene de la etapa 0):** las quince tablas nuevas necesitan repetir el paso del usuario de la app después del despliegue.

## 8. Infraestructura

- **Backups:** copia automática diaria de la base fuera de Railway (cifrada, en almacenamiento privado), con **prueba de restauración** periódica. Copia previa a cada despliegue a producción con migraciones.
- **Cambios de base solo por migración, nunca con push** (decidido, `02`, sección 5.b), y **migraciones compatibles hacia atrás** (primero agregar, después quitar), para poder volver a la versión anterior.
- **Registro de errores y alertas:** errores de la app, tareas fallidas, salud del servicio, certificado por vencer, diferencias de conciliación.
- **Usuario de base sin permiso de borrado ni de modificación** sobre las tablas de dinero y de auditoría.
- **Dependencias al día:** actualización automática de dependencias y un procedimiento para desplegar parches de seguridad a todas las instancias.
- **Si se cae la plataforma** (no el internet del local): planilla en papel y carga posterior. Procedimiento escrito para el personal.

## 9. Abuso de lo público

- **Retención de reservas:** límite por IP y por cliente, tope de personas por retención, máximo de retenciones simultáneas sin pagar y captcha. Sin esto, un bot puede bloquear todo el aforo de un sábado.
- Límite de intentos en inicio de sesión, PIN, códigos de verificación, canje de gift cards y cupones.

## 10. Verificación en cada etapa

- **Cada etapa cierra con una revisión de seguridad** del código nuevo (`/security-review`) antes de pasar a la siguiente. Está contada en el plan (`10`).
- Pruebas automáticas obligatorias de seguridad: permiso en cada acción, acceso de un cliente a datos de otro, PIN fuera de dispositivo enrolado, aviso de pago con firma inválida.

## 11. A validar con el abogado y el contador

Claude no es abogado ni contador: son puntos para llevarles. Ninguno está resuelto.

| Tema | Con quién | Qué preguntar |
|---|---|---|
| Firma de contingentes | Abogado | Un docente no es representante legal de los chicos. ¿El texto grupal declara que la institución tiene la autorización de los padres? |
| Saltadores anónimos | Abogado | Qué valor tiene una firma por "N saltadores sin identificar" |
| Fotos de menores en la galería | Abogado | Consentimiento de uso de imagen; ¿se suma al texto del deslinde? |
| Ley 25.326 | Abogado | Registro de la base, pedidos de baja y plazo de conservación de consentimientos y datos de menores |
| Contrato de tratamiento de datos | Abogado | Entre nosotros (prestador) y cada cliente |
| Servidores fuera del país | Abogado | Hasta donde sabemos, Railway no tiene región en Sudamérica: transferencia internacional de datos |
| Botón de arrepentimiento | Abogado | Si aplica a la venta online de turnos con fecha, y cómo convive con la política de cancelación |
| Data Fiscal en la web | Contador | Si hay que mostrarlo en el pie |
| Señas | Contador | Si cada cobro (seña y saldo) lleva su comprobante |
| Gift cards | Contador | Si se facturan al venderlas o al canjearlas, según sean por producto o por monto |
| Cobro sin comprobante fiscal con débito | Contador | Decidido por el cliente (ver `04`); los cobros con débito los informa el procesador a ARCA |
