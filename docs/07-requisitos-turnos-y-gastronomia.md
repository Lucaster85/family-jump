# Requisitos de turnos y gastronomía (notas del usuario)

> Fuente: notas sueltas del usuario, 2026-11-13. Son **puntos a tener en cuenta**, no requerimientos cerrados. Cada punto tiene: qué dice la nota, cómo lo entiendo, qué implica para el modelo y qué falta confirmar. Las prioridades de la sección 3 son **propuestas de Claude**, no decisiones; el alcance vigente de cada entrega está en `10`.

## 1. Resumen

| # | Nota | Dónde cae |
|---|---|---|
| 1 | Pagos parciales para reservar | Reservas, ventas y pagos |
| 2 | Integración con Mercado Pago | Pagos |
| 3 | Una sola cuenta al pagar la hora de salto en el local, con comida, combos, medias y bebidas opcionales | Check-in, caja |
| 4 | Gift cards con diseño y sin precio visible | Fidelización y vouchers |
| 5 | La comanda sale según el tipo de producto | Gastronomía, impresión |
| 6 | Cortesías, comanda errónea y mesas internas | Gastronomía, stock, caja |
| 7 | Cumpleaños: el stock baja al finalizar y validar lo consumido | Eventos, stock |
| 8 | Descuentos inmediatos en la reserva | Reservas |
| 9 | Importación de contingentes | Reservas |
| 10 | Capital en inventario | Stock, reportes |

## 2. Detalle por nota

### 1. Pagos parciales para reservar
- **Cómo lo entiendo:** una reserva se puede pagar en varios pagos (seña y saldo) contra la misma venta.
- **Impacto en el modelo:** varios pagos por venta; estado de pago (pendiente, parcial, pagado); regla de seña por producto (porcentaje o monto); vencimiento de la seña y del saldo; qué pasa si no se paga a tiempo (la reserva se libera y recupera aforo).
- **A confirmar:** porcentaje de seña, plazos, y qué se devuelve si el cliente cancela.

### 2. Integración con Mercado Pago
- **Cómo lo entiendo:** cobro online de reservas y pedidos, con pagos parciales y reembolsos.
- **Impacto en el modelo:** checkout online, QR, **webhooks** (la confirmación llega de forma asíncrona y puede repetirse, así que el procesamiento tiene que ser idempotente), reembolsos y, si el local lo usa, Point. Las credenciales son **por instalación**: cada cliente tiene su propia cuenta.
- **Seguridad** (revisión del 2026-11-14): validar la firma de cada aviso, consultar el pago a la API, resolver el pago que llega después de vencida la retención, y conciliar a diario (`14`, sección 5).
- **A confirmar:** qué cuenta de Mercado Pago tiene el cliente y si usa Point.

### 3. Una sola cuenta al pagar la hora de salto en el local
- **Cómo lo entiendo:** al pagar la hora de salto en el local, opcionalmente se suman combos, comida, medias y gaseosas **en la misma cuenta y el mismo cobro**. Después de eso, la gastronomía tiene **cuentas propias (mesas)**: no hay una cuenta abierta que siga a la familia.
- **Impacto en el modelo:**
  - Una venta de recepción puede incluir ítems de **cualquier unidad de negocio**.
  - Los ítems que se producen (combos, comida) **generan comanda en su sector aunque se hayan vendido en recepción**.
  - La restricción "qué cobra cada caja" tiene que considerar el contexto (check-in) y no solo la unidad de negocio. Esto ajusta lo escrito en `04`.
  - Esto contradice parcialmente la recomendación previa de una cuenta abierta ligada a la reserva; ver `03` y `00`.
- **Decidido (por ahora):** la comanda de lo vendido en el check-in se genera **al cobrar**. Una vez cerrada esa cuenta, queda cerrada: como la familia paga antes de saltar, si quiere pedir algo más va a la caja y abre una **cuenta nueva en una mesa**.

### 4. Gift cards con diseño y sin precio visible
- **Cómo lo entiendo:** tarjetas con diseño propio que **no muestran el monto**. Probablemente representan una experiencia (por ejemplo "1 hora de salto") y no un valor.
- **Impacto en el modelo:** plantillas de diseño que carga el cliente; personalización (de, para, mensaje); código único y QR; entrega por email, WhatsApp o PDF imprimible; canje en la reserva o el check-in; vencimiento; saldo si vale por monto.
- **Contable (decidido por el usuario):** la gift card **es un ingreso al momento de la compra**: quien la regala paga y esa plata entra a la caja. Al canjearla no se registra un nuevo ingreso; el canje solo consume lo que la gift card representa (y, si es salto, ocupa aforo).
- **Canje según el tipo** (revisión del 2026-11-14): si vale por un producto, la línea queda sin cobro; si vale por un monto, el canje es un medio de pago que no cuenta como ingreso (`09`, sección 8.5).
- **A confirmar:** ¿vale por un producto (1 hora) o por un monto oculto? Si suben los precios, ¿se respeta lo que se pagó? ¿Se vende por la web, en el local, o en ambos?

### 5. La comanda sale según el tipo de producto
- **Cómo lo entiendo:** cada producto o categoría tiene un **sector de producción**. Ejemplo de la nota: gaseosa o agua sale por **caja**, la hamburguesa va a **cocina**. O sea, "caja" también es un sector y no alcanza con pensar solo en cocina y barra.
- **Impacto en el modelo:** sector configurable por categoría, con excepción por producto; un pedido genera una comanda por sector; cada sector tiene sus impresoras o pantallas.
- **Impresoras:** hay impresoras que imprimen tanto la comanda como el ticket fiscal. El modelo de impresora **está pendiente de pasar**. El agente de impresión tiene que permitir que **una misma impresora cumpla varios roles** (comanda, ticket de caja, ticket fiscal). Si se usa factura electrónica, cualquier térmica sirve para ambas cosas; si se usa controlador fiscal, depende del modelo.
- **A confirmar:** modelo de las impresoras, y qué sectores existen hoy (cocina, caja, barra, otros).

### 6. Cortesías, comanda errónea y mesas internas
- **Aclaración de término:** acá "invitación" significa **cortesía de la casa**. No hay que confundirla con la invitación digital de cumpleaños (módulo de eventos).
- **Cómo lo entiendo:** tres casos de **salida sin cobro**:

| Caso | Se cobra | Descuenta stock | Afecta la caja diaria | Qué debe quedar registrado |
|---|---|---|---|---|
| Cortesía (invitación de la casa) | No | Sí | No | Quién autorizó, motivo, costo de cortesías |
| Comanda errónea (error de pedido o de cocina) | No | Sí, si ya se preparó | No | Error por mozo, sector y producto |
| Mesa interna (consumo de socios, dueños, empleados) | No | Sí | No | **Saldo por persona**: plata que no ingresa |

- **No confundir con "venta sin factura":** esa sí se cobra, sí entra a la caja y sí es ingreso; solo carece de comprobante fiscal (ver `04`).
- **Impacto en el modelo:**
  - Un motivo de no cobro por ítem o por cuenta, con **autorización de encargado y motivo obligatorio**, y auditoría.
  - Un movimiento de stock con tipo propio para cada caso (cortesía, error, consumo interno), valuado al costo.
  - La mesa interna es una mesa de tipo especial con un beneficiario (socio, dueño o empleado) que acumula saldo.
  - Si la comanda se anula **antes** de enviarse a cocina, no hay consumo; si ya se preparó, el stock sí baja.
  - Reportes: costo de cortesías, errores por mozo y por sector, consumo interno por persona.
- **Confirmado por el cliente (2026-11-14):** el consumo interno, tanto de empleados como de socios o gerentes, se contabiliza **a costo final**.
- **A confirmar:** ¿se le descuenta al empleado (cuenta corriente) o es costo de la empresa? ¿Hay topes por persona?

### 7. Cumpleaños: el stock baja al finalizar
- **Cómo lo entiendo:** al vender un pack (el ejemplo es de 50 pizzetas) el evento tiene un consumo **planificado**, pero el stock real baja cuando se **cierra el evento y se valida lo consumido** (por ejemplo, 30 de las 50).
- **Impacto en el modelo:** movimiento de stock **diferido** a nivel evento; estados del evento (reservado, en curso, cerrado y validado); y, opcional, un "stock comprometido" para planificar cocina y compras.
- **A confirmar:** entiendo que el precio del pack es fijo aunque se consuma menos; ¿es así? Y lo que no se cocinó nunca llegó a usarse, así que no baja del inventario.

### 8. Descuentos inmediatos en la reserva
- **Cómo lo entiendo:** al reservar se puede aplicar un descuento, en porcentaje o en monto, **sobre el precio real**, que sigue visible (por ejemplo 30 personas con precio por grupo, o amigos).
- **Impacto en el modelo:** línea de descuento por ítem o por total; motivo; quién lo autorizó; **topes por rol** (por ejemplo recepción hasta cierto porcentaje y el encargado más); la seña se calcula sobre el precio ya descontado; reporte de descuentos otorgados.
- **A confirmar:** topes por rol y si el descuento es por reserva completa o por ítem.

### 9. Importación de contingentes
- **Cómo lo entiendo:** subir un Excel o CSV con los datos de cada niño (por ejemplo, una escuela con 70 chicos) para crear de una vez el grupo con todos los saltadores.
- **Impacto en el modelo:** plantilla descargable; validación fila por fila con informe de errores; detección de duplicados contra familias existentes; el grupo o institución como responsable; los 70 chicos consumen **aforo** de la franja.
- **Puntos delicados:**
  1. **Consentimiento (respondido):** hay **un responsable sobre todos los niños** del contingente y es esa persona la que firma el consentimiento. El modelo necesita que una firma cubra a varios saltadores.
  2. **Datos de menores cargados por un tercero:** no se asume opt-in de marketing; esos chicos no entran en promociones hasta tener consentimiento (Ley 25.326).
  3. **Facturación (decidido):** si el cliente pide **factura A**, se tiene que poder emitir.
- **A confirmar:** columnas del Excel que usan hoy, cómo cobran (¿un solo pago de la institución?) y cómo resuelven el consentimiento hoy.

### 10. Capital en inventario
- **Cómo lo entiendo:** el stock es capital invertido en el negocio y hay que poder **medirlo en los informes**.
- **Impacto en el modelo:** costo por insumo o producto (viene de las compras); método de valuación (costo promedio ponderado o último costo); **stock valorizado** por fecha (con una foto periódica para ver la evolución), por categoría y por unidad de negocio; mermas, cortesías y consumo interno valorizados.
- **Decidido por el usuario (2026-11-13):** stock por **ingredientes con recetas**, más productos de reventa, combos, variaciones y elaboraciones propias (como una salsa que descuenta sus ingredientes al prepararse). Con merma flexible y ajuste por conteo físico. Detalle en `09`, sección 12.

## 3. Efectos transversales

- **El inventario pasa a ser parte del núcleo**: lo usan gastronomía, medias y merchandising, y los reportes de capital. Sus movimientos tienen tipos: compra, venta, cortesía, error, consumo interno, consumo diferido de evento y ajuste.
- **Venta con motivo de no cobro**, y descuentos con motivo y autorización.
- **Sector de producción por producto**, independiente de dónde se vendió.
- **Varios pagos por venta.**
- **Importación masiva** con validación.
- **Gift cards con plantillas de diseño.**

### Prioridad propuesta (de Claude, a discutir)

| Etapa | Notas |
|---|---|
| **MVP de reservas** | 1 pagos parciales, 2 Mercado Pago, 8 descuentos en la reserva |
| **v1 temprana** (operación del local) | 3 cuenta única en el check-in, 5 sector por producto, 6 salidas sin cobro, 9 importación de contingentes |
| **v1** | 4 gift cards con diseño, 7 stock diferido en cumpleaños, 10 capital en inventario |

El punto 10 depende de cuándo entre el módulo de stock; si el cliente lo necesita desde el día uno, sube.

## 4. Respuestas del usuario (2026-11-13)

- **Cuenta única en el check-in: confirmada.** La familia llega, paga el salto y puede sumar combos, gaseosas, etc. Esa cuenta se cierra al cobrar y la comanda de esos ítems sale en ese momento. Para pedir algo después, cuenta nueva en una mesa.
- **División de mesas (requisito nuevo):** una cuenta de mesa se tiene que poder **dividir en varios pagos**, por ejemplo cuando dos familias comparten mesa y cada una paga lo suyo.
  - Inferencia de Claude, a confirmar: dividir por ítems (cada familia paga lo que pidió), en partes iguales o por monto; y cada parte con su propio comprobante.
- **Contingentes:** firma el consentimiento **un responsable** por todos los niños. Si se pide **factura A**, se emite.
  - A confirmar: si el texto legal para contingentes es el mismo que el de las familias o uno específico.
- **Gift cards:** son **ingreso al momento de la compra**.
- Siguen pendientes las demás preguntas de la sección 2 (seña, Mercado Pago, gift card por producto o por monto, impresoras, saldo de mesas internas, stock por insumo o por producto, topes de descuento).
