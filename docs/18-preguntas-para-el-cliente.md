# Preguntas y trámites pendientes con el cliente

> Creado el 2026-11-14. Es la **lista única** de lo que falta preguntarle o pedirle al cliente, a su contador y a su abogado. Reemplaza la lista que estaba en `06`, sección 4, y junta las preguntas que estaban sueltas en otros documentos.
>
> **Estado: todas pendientes, salvo la 7.4, respondida en parte.** Cuando llegue una respuesta, se anota acá y se actualiza el documento que corresponda.

## Cómo leer esta lista

Cada punto dice **qué frena** si no hay respuesta:

- **Frena la etapa X:** sin la respuesta no se puede terminar esa parte. Hay que tenerla antes.
- **No frena (configuración):** el sistema lo resuelve con un valor editable desde el admin. Se arranca con el **valor inicial** indicado y el cliente lo cambia cuando quiera. Esto es lo que permite ejecutar sin esperar respuestas.

Los **valores iniciales son propuesta de Claude**: sirven para arrancar, no reemplazan la respuesta del cliente.

Los marcados con **(semana 1)** son trámites que tardan: conviene iniciarlos apenas arranque la ejecución.

## 1. Trámites y materiales a pedir (semana 1)

| # | Qué | A quién | Qué frena |
|---|---|---|---|
| 1.1 | **Credenciales de Mercado Pago** (prueba y producción) y si usa Point | Cliente | Etapa 5 (pagos online) |
| 1.2 | **Muestra de la exportación de clientes de Neftis**; verificar si trae el saldo de puntos. Tiene datos personales: **nunca va al repositorio** | Cliente | Bloque H (migración) |
| 1.3 | **Marca y modelo de las impresoras** (recepción, caja, cocina) y resto del equipo: computadoras, tablets, posnet | Cliente | Bloque A (impresión de tickets) |
| 1.4 | **Condición fiscal del emisor** (Responsable Inscripto → A/B; monotributista → C). Dato del usuario: el cliente **ya factura por web service** y puede necesitar Factura A, lo que indica Responsable Inscripto; falta que lo confirme el contador y si el contador exige **controlador fiscal** en lugar de factura electrónica | Contador | Bloque C (facturación) |
| 1.5 | **Certificado de homologación de ARCA: ya está** (lo tiene el usuario, para las pruebas). Falta el de producción (1.5.c) | Contador | Bloque C |
| 1.5.b | **Punto de venta de tipo "web services":** ¿uno nuevo para Family Jump o el que ya usa el sistema actual? El cliente ya factura por web service. Se resuelve con el contador cuando haga falta; no frena el plan. Recomendación: uno propio, para no compartir la numeración mientras los dos sistemas conviven (`04`, sección 10.7) | Contador | Salida a producción |
| 1.5.c | **Certificado de producción:** ¿uno nuevo para Family Jump o el que ya usa el sistema actual? ¿Lo genera el cliente con su CUIT o delega el servicio en nosotros? Se resuelve con el contador cuando haga falta (`04`, sección 10.7) | Contador | Salida a producción |
| 1.6 | **Textos legales de consentimiento** y su vigencia (por visita o anual) | Abogado | Etapa 2 (consentimientos); se puede construir con un texto de prueba, pero no salir a producción |
| 1.7 | **Material de marca:** logos, colores, fotos, videos | Cliente | Diseño (tarea 1.1) |
| 1.8 | **Verificación del negocio en Meta**, si va a querer avisos por WhatsApp o la bandeja de mensajes | Cliente | Nada de la entrega 1 (2 a 6 semanas de trámite) |
| 1.9 | **Dominio** de la web y quién lo administra; cuenta de **Google** para el ingreso de clientes | Cliente | Salida a producción |

## 2. Preguntas al cliente sobre el salto y las reservas

| # | Pregunta | Qué frena | Valor inicial si no hay respuesta |
|---|---|---|---|
| 2.1 | **Zonas y aforo:** cuántas zonas hay, capacidad de cada una, si un ticket vale para todas, si el acompañante de Kids Zone cuenta en el aforo, y si hay un tope total del local | No frena (configuración) | **Diseño genérico** (decidido el 2026-12-05, `etapas/etapa-4-reservas-y-aforo.md`, punto 1 de 2.3): zonas con capacidad propia que carga el admin, cada salto ocupa una zona, sin tope total del local; el acompañante es un producto que ocupa o no lugar. Conviene igual pedirle los datos para cargarlos |
| 2.2 | **Productos y precios:** qué vende (hora, packs de 2 o 3 horas), precios por día, franja y feriado | No frena (configuración) | Datos de ejemplo |
| 2.3 | **Días y horarios de apertura**, feriados y días especiales | No frena (configuración) | Datos de ejemplo |
| 2.4 | **Venta en el momento:** si alguien llega a las y 20, ¿se le vende la franja en curso o la siguiente? | No frena (configuración) | Recepción vende la franja en curso hasta 20 minutos después de empezar; la web, solo franjas que no empezaron (decidido el 2026-12-05, etapa 4, punto 8 de 2.3) |
| 2.5 | **Cancelación y reprogramación:** plazos y qué se devuelve | No frena (configuración) | Reprogramar hasta 24 horas antes; sin devolución automática. El cliente reprograma desde "Mis reservas", hasta 2 veces (configurable), si no sube el precio y no cancela desde el portal (adoptado el 2026-12-05, etapa 4, 2.4) |
| 2.6 | **Reprogramar a una franja donde la promo no vale:** ¿se cobra la diferencia? | No frena | Se recalcula y se cobra la diferencia: en la etapa 4, en el local (lo registra recepción); desde la etapa 5, también por la web (decidido el 2026-12-05, etapa 4, punto 4 de 2.3) |
| 2.7 | **Seña:** porcentaje y plazo para pagar el saldo | No frena (configuración) | Pago total en la reserva común; seña solo en cumpleaños |
| 2.8 | **Promos:** si se combinan entre sí; si hay conflicto, cuál gana | No frena (configuración) | No se combinan; gana la de más arriba en la lista. Cada promo tiene "Se puede sumar con otras" (decidido el 2026-12-05, `etapas/etapa-3-catalogo-precios-y-promociones.md`, punto 4 de 2.3) |
| 2.9 | **Descuentos en recepción:** topes por rol, y si son por reserva completa o por ítem | No frena (configuración) | Por ítem y por reserva; topes por defecto: recepción 10 %, encargado 30 %, admin 100 % (decidido el 2026-12-05, etapa 4, punto 7 de 2.3) |
| 2.10 | **Pases de varias visitas** (por ejemplo, 10 horas): ¿los vende? | Bloque G | No se venden |
| 2.11 | **Medias:** talles y precios | No frena (configuración) | Producto con talles de ejemplo. Si un cumpleaños las incluye o no **ya no se pregunta**: el cliente arma sus paquetes (decidido el 2026-11-14) |
| 2.12 | **Saltadores sin datos:** cómo quedan cubiertos por el consentimiento (también es pregunta para el abogado, 6.3) | Etapa 2 | El adulto que paga firma una vez por "N saltadores sin identificar" |
| 2.13 | **Con cuánta anticipación** se puede reservar (define hasta cuándo se generan las franjas) | No frena (configuración) | 90 días (adoptado en la etapa 4) |
| 2.14 | **2x1 y 3x2 con productos distintos:** con un 2x1 en "1 hora" y "2 horas", ¿una de cada una forma un grupo y la más barata sale gratis? | No frena | Sí: se arman grupos de mayor a menor precio y en cada grupo sale gratis la más barata (decidido el 2026-12-05, etapa 3, punto 5 de 2.3) |

## 3. Preguntas al cliente sobre cumpleaños, grupos y gift cards

> **Decidido por el usuario (2026-11-14):** el cliente arma él mismo sus paquetes de cumpleaños y eventos, sus packs de grupos y sus promociones. Qué incluye cada uno y a qué precio no se le pregunta: se configura.

| # | Pregunta | Qué frena | Valor inicial si no hay respuesta |
|---|---|---|---|
| 3.1 | **Cumpleaños y eventos:** **no es una pregunta que frene** (decidido el 2026-11-14). El cliente arma sus paquetes desde la administración: qué incluye cada uno, precios por día, horario y sala, mínimos, bonificados. Conviene pedirle sus paquetes actuales solo como **casos de prueba** del armador | No frena (configuración) | Se prueba con los tres cumpleaños de Altitude como caso de referencia |
| 3.2 | **Anticipación** con la que se reserva un cumpleaños y **seña** | No frena (configuración) | 60 días; seña del 30 % |
| 3.3 | **Consumo del cumpleaños:** ¿el precio del paquete es fijo aunque se consuma menos? | Bloque E | Sí, es fijo |
| 3.4 | **Contingentes:** qué columnas tiene la planilla que usan hoy, cómo cobran (¿un solo pago de la institución?) y cómo resuelven hoy el consentimiento | Bloque F | Plantilla propia con nombre, apellido, DNI y fecha de nacimiento; un solo pago |
| 3.5 | **Gift cards:** ¿valen por un producto (1 hora) o por un monto? Si suben los precios, ¿se respeta lo pagado? ¿Se venden por la web, en el local o en ambos? | Bloque G | Los dos tipos; por producto respeta lo pagado; se venden en ambos |

## 4. Preguntas al cliente sobre el local y la operación

| # | Pregunta | Qué frena | Valor inicial si no hay respuesta |
|---|---|---|---|
| 4.1 | **Cajas:** cuántas cajas físicas y arqueos hay | Bloque B | Una caja en recepción |
| 4.2 | **Quién puede cobrar sin comprobante fiscal** y con qué medios de pago | No frena (configuración y permisos) | Efectivo y débito (decidido); permiso solo para admin y encargado |
| 4.3 | **Quién va a editar la web**, quién administra al personal y qué personas usan el sistema | No frena (roles editables) | Roles iniciales de `15`, sección 8 |
| 4.4 | **Qué cubre hoy Neftis** en el local (caja, facturación, carta, reservas, fidelización), para planificar la convivencia | Salida a producción | — |
| 4.5 | **Conexión del local:** si acepta sumar doble conexión con 4G y batería (ver `13`) | Nada (recomendación) | — |
| 4.6 | **Web:** ¿videos subidos o de YouTube o Vimeo? ¿Hace falta una sección de novedades? ¿Ventanas emergentes de promo además de banners? ¿Solo español? | CMS (tareas 1.3 a 1.6) | Videos de YouTube o Vimeo; sin novedades; sin ventanas emergentes; solo español |

## 5. Preguntas al contador

| # | Pregunta | Qué frena | Valor inicial si no hay respuesta |
|---|---|---|---|
| 5.1 | Si **seña y saldo** llevan cada uno su comprobante | Bloque C | Un comprobante por cada cobro |
| 5.2 | Cuándo se factura una **gift card**: al venderla o al canjearla, según sea por producto o por monto | Bloques C y G | Al venderla |
| 5.3 | **Cobro sin comprobante fiscal con débito:** decidido por el cliente; el procesador informa esos cobros a ARCA. Que el contador lo sepa | Nada | — |
| 5.4 | Si hay que mostrar el **Data Fiscal** en la web | Salida a producción | Se deja el lugar en el pie, apagado |
| 5.5 | **Facturar si se cae ARCA:** comprobante interno y facturar después, o régimen de contingencia (CAEA) | Bloque C | Comprobante interno y factura después |
| 5.6 | **Tope para facturar a consumidor final sin identificarlo:** a partir de qué monto la factura tiene que llevar el documento del comprador | Bloque C | Se manda el DNI del responsable siempre que el sistema lo tenga |
| 5.7 | **IVA discriminado en la factura a consumidor final** (transparencia fiscal): si el ticket tiene que mostrar el IVA contenido y cómo | Bloque C | Se muestra |
| 5.8 | Si los comprobantes llevan **percepciones u otros tributos** además del IVA | Bloque C | No llevan |
| 5.9 | **Concepto de los comprobantes:** la hora de salto como servicio y las medias como producto | Bloque C | Así |
| 5.10 | **Alícuotas de IVA** de lo que vende el local: ¿alcanza con 21 % y 10,5 %? | Bloque C | Solo 21 % (por defecto) y 10,5 %; se suma otra si hace falta (decidido el 2026-12-05, etapa 3, punto 8 de 2.3) |

## 6. Preguntas al abogado

| # | Pregunta | Qué frena | Valor inicial si no hay respuesta |
|---|---|---|---|
| 6.1 | **Vigencia del consentimiento:** por visita o por un plazo | No frena (configuración) | Anual |
| 6.2 | **Firma de contingentes:** un docente no es representante legal de los chicos. ¿El texto grupal declara que la institución tiene la autorización de los padres? ¿Es un texto distinto al de las familias? | Bloque F | Texto propio para grupos, cargado por el cliente |
| 6.3 | **Saltadores sin datos:** qué valor tiene una firma que no identifica al menor | Etapa 2 | Ver 2.12 |
| 6.4 | **Fotos de menores** en la galería: autorización de uso de imagen; ¿se suma al texto del consentimiento? | Salida a producción | No se publican fotos de menores sin autorización |
| 6.5 | **Ley 25.326:** registro de la base, pedidos de baja y plazos de conservación | Salida a producción | — |
| 6.6 | **Botón de arrepentimiento** en la venta online | Salida a producción | Se deja el lugar en el pie, apagado |

## 7. Para la entrega 2 (gastronomía): no frenan la entrega 1

| # | Pregunta | A quién |
|---|---|---|
| 7.1 | ¿La comanda se mezcla con el salto o van cuentas separadas? ¿Cuántas cajas y arqueos habrá con la gastronomía? | Cliente |
| 7.2 | **Ver un servicio real:** cómo trabajan hoy caja, cocina y mozos | Cliente |
| 7.3 | **Sectores de comanda** que existen hoy (cocina, caja, barra, otros) | Cliente |
| 7.4 | **Consumo interno** (socios, dueños, empleados). **Respondido el 2026-11-14: se contabiliza a costo final**, para empleados y para socios o gerentes. Falta: ¿se le descuenta al empleado o es costo de la empresa? ¿Hay topes por persona? | Cliente |
| 7.5 | **División de cuentas de mesa:** por ítems, en partes iguales o por monto; ¿cada parte con su comprobante? | Cliente y contador |
| 7.6 | **Método de valuación del inventario:** costo promedio ponderado o último costo | Contador |

## 8. Para más adelante

| # | Pregunta | A quién |
|---|---|---|
| 8.1 | Acceso a los mensajes directos de TikTok, si se quiere en la bandeja unificada | Cliente |
| 8.2 | **Gestión de personal:** todas las preguntas de `16`, sección 2 (alcance de la liquidación, convenio, turnos, licencias, forma de pago) | Cliente y contador |
| 8.3 | Ubicación de los empleados al fichar: es un dato personal; cómo informarlo y pedir conformidad | Abogado |

## 9. Nuestros, como proveedores del sistema

No son preguntas al cliente, pero hay que resolverlos antes de la salida a producción:

1. **Contrato de tratamiento de datos** con cada cliente.
2. **Servidores fuera del país:** qué implica para los datos personales.
3. **Costo mensual por instalación** (Railway, R2, PrintNode, email), antes de ponerle precio al producto.
4. **Servicio de email:** hoy no hay ninguno, y el sistema queda preparado pero sin enviar (decidido el 2026-11-14). No hace falta un servidor propio: alcanza con un servicio de envío (por ejemplo Resend) y unos registros en el dominio. **Hay que tenerlo antes de la salida a producción**, porque sin email no funcionan: crear cuenta de cliente con email y contraseña, recuperar contraseña, la confirmación de la reserva, los recordatorios, la copia del consentimiento firmado y el código para vincular la cuenta por DNI.

Detalle de los puntos legales en `14`, sección 11.

## 10. Resumen: qué hay que tener antes de cada parte

| Antes de | Hace falta |
|---|---|
| Diseño (tarea 1.1) | 1.7 |
| Etapa 2 | 1.6 (texto de prueba alcanza para construir), 2.12 |
| Etapa 4 | Nada (2.1 se resolvió con el diseño genérico) |
| Etapa 5 | 1.1 |
| Bloque A | 1.3 |
| Bloque C | 1.4, 5.1, 5.2, 5.6 a 5.9 (el bloque se desarrolla y se prueba con el certificado de homologación, que ya está) |
| Bloque E | 3.3 |
| Bloques F, G y H | 3.4 · 3.5 · 1.2 |
| Hito 2 (reservas online con pago) | Servicio de email (sección 9, punto 4) |
| Salida a producción | 1.5.b, 1.5.c, 1.9, 4.4, 5.4, 6.4, 6.5, 6.6 y la sección 9 |

La **etapa 0 no depende de ninguna respuesta**: se puede empezar ya.
