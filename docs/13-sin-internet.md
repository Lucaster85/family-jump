# Qué pasa si se corta internet

> Análisis del 2026-11-14 a pedido del usuario. El usuario sabe que **no se va a desarrollar ahora** una solución; quiere entender el tema y no cerrarse el camino. Todo lo que sigue es **análisis y propuesta de Claude**, salvo lo marcado como decidido.

## 1. Qué deja de funcionar

La app corre en Railway: sin internet en el local, el local no la ve.

| Función | Sin internet en el local |
|---|---|
| Reservas online de los clientes | **Siguen funcionando** (el cliente usa su propia conexión), pero el local no las ve |
| Recepción, check-in, tablero de aforo | No funcionan |
| Cobro en caja | No funciona (salvo anotar a mano) |
| Mercado Pago (QR, Point, link) | No funciona; queda efectivo (un Point con chip de datos propio podría seguir) |
| Factura electrónica (ARCA) | No se puede pedir el CAE en el momento |
| Impresión con **PrintNode** | **No funciona**: el trabajo viaja por la nube |
| Comandas (entrega 2) | No funcionan |

### Aclaración del usuario: los celulares siguen teniendo internet

Que el local se quede sin internet **no deja sin internet a los celulares** (usan datos móviles). Como la app es mobile first, el equipo puede seguir **viendo las reservas y validando los QR desde el celular**. Consecuencias (criterio de Claude):
- El check-in y el tablero de aforo **siguen funcionando** desde los celulares, contra el servidor, sin desarrollo extra.
- Los pagos con **QR de Mercado Pago** también: el cliente paga con su celular y la confirmación llega al servidor, que el equipo ve desde su celular.
- La **PC de recepción** puede conectarse al **celular como módem** (zona Wi-Fi o cable USB) y seguir funcionando completa, **incluida la impresión con PrintNode**. Es una versión improvisada del nivel 1, sin comprar nada.
- Esto **baja mucho la urgencia** de los niveles 3 y 4.
- Con datos móviles los **microcortes** son frecuentes: las pantallas en vivo avisan cuando quedan sin conexión y se recuperan solas (ver `02`, sección 5.d).

## 2. Cuatro niveles de solución, de menor a mayor esfuerzo

### Nivel 1: que no se corte (sin desarrollo, la más efectiva)

- **Router con doble conexión** (fibra o cable + módem 4G/5G con chip de datos) y **cambio automático** cuando se cae la principal. Equipo del orden de USD 100–250 más el plan de datos.
- **UPS** (batería) para el router, el módem y la PC de recepción, para cortes de luz breves.

Resuelve la gran mayoría de los cortes sin tocar el software. **Recomendación: proponérselo al cliente antes de salir a producción.**

### Nivel 2: modo contingencia manual (esfuerzo bajo)

- La app guarda en el dispositivo de recepción la **agenda del día** (reservas, participantes, consentimientos vigentes), para poder **consultarla sin internet**.
- Se atiende con esa lista y una planilla en papel; al volver internet, se cargan los check-ins y las ventas.
- Tamaño estimado: **M a L**.

### Nivel 3: app web que trabaja sin conexión (PWA) (esfuerzo medio)

- La misma web, instalable en la PC o tablet, con **almacenamiento local** y una **cola de operaciones** que se sincroniza al volver internet: check-in y ventas sin conexión.
- Sin instalar programas: sirve en PC, tablet o celular.
- Límites: **no puede imprimir sin internet con PrintNode** (es nube), el almacenamiento del navegador es menos confiable y la sincronización en segundo plano depende del navegador.

**Cómo funciona el almacenamiento local** (pregunta del usuario):
- **La copia local se mantiene siempre, no solo cuando se corta.** Cuando internet se cae ya no se puede descargar nada, así que la app tiene que tener guardado de antemano lo que va a necesitar: la agenda del día (y la del siguiente), los participantes y sus consentimientos vigentes, los precios. Esa copia se **actualiza sola en segundo plano** mientras hay conexión.
- **Las operaciones nuevas van al servidor mientras hay internet**, como siempre. Solo si no hay conexión se guardan en una **cola local** (check-ins, ventas, cobros en efectivo).
- **Al volver internet, la cola se envía sola** al servidor, en orden, y la app avisa si algo no se pudo aplicar (por ejemplo, una franja que mientras tanto se llenó con ventas web).
- En Windows con Chrome o Edge, una PWA instalada puede pedir almacenamiento **persistente** (para que el navegador no lo borre) y sincronizar en segundo plano.
- **Imprimir sin internet** sí es posible como respaldo: con el modo kiosco del navegador (`12`), que imprime por el driver de Windows sin pasar por la nube.
- **Facturar sin internet:** se emite comprobante interno y se factura al volver, o se usa el CAEA de ARCA (a confirmar con el contador).
- Cuidado: la copia local tiene **datos personales**; en una PC compartida hay que limitar qué se guarda y borrarlo al cerrar sesión.

### Nivel 4: aplicación de escritorio híbrida (esfuerzo alto)

Es la alternativa que mencionó el usuario.
- Una app de escritorio (Electron o Tauri) que muestra la misma interfaz, pero con **base de datos local** (SQLite) y un **motor de sincronización** con el servidor.
- Imprime **directo a las impresoras** por USB o red, sin nube. En la práctica, es el **agente propio de impresión** con interfaz.
- Para facturar sin internet, ARCA tiene un régimen de contingencia, el **CAEA** (código de autorización anticipado): se piden códigos por período y se informan los comprobantes después. **Confirmar con el contador** si aplica al cliente.
- Tamaño estimado: varias tareas XL (sincronización, base local, impresión directa, CAEA): **unas 4 a 6 semanas** con 30 h por semana.

## 3. Lo difícil de trabajar sin conexión

- **Aforo:** mientras el local está sin internet, la web sigue vendiendo y el local no lo ve. Al reconectar puede haber sobreventa de una franja. Opciones: dejar un margen de capacidad, o frenar la venta online si el local avisa que está sin conexión.
- **Reservas web hechas durante el corte:** el cliente llega con un QR que el local no conoce. Solución: un **QR firmado** que el local puede validar sin consultar al servidor.
- **Números de venta y comprobantes:** si dos lugares crean ventas sin conexión, la numeración choca. Se resuelve con identificadores generados en el dispositivo y numeración asignada al sincronizar (o por punto de venta).
- **Conflictos:** dos cambios al mismo dato desde lugares distintos. Ayuda mucho que el dinero sea **solo de agregado** (decidido: no se edita ni se borra, se anula o se compensa).

## 4. Qué conviene decidir ahora para no cerrarse el camino

Cuestan poco hoy y mucho después:

1. **Identificadores generables en el dispositivo** (ULID o UUID) en las tablas que alguna vez se crearían sin conexión: clientes, participantes, reservas, check-ins, ventas, líneas, pagos, comprobantes internos y movimientos de caja. **Afecta la etapa 0**: **Decidido: ULID como clave primaria en todas las tablas** (ver `09`, sección 1).
2. **QR de reserva firmado** (con la clave del servidor), validable sin consultar la base. **No se hace por ahora:** como los niveles 2 a 4 quedaron descartados, el QR lleva un código opaco que se busca en el servidor. Si algún día se trabaja sin conexión, se firma con un par de claves para que el dispositivo que valida no tenga la clave que firma.
3. **Lógica de negocio separada de Next** (`src/core`, ver `02`, sección 2), para poder correrla también en una app local. **Decidido.**
4. **Interfaces ya decididas:** `PrintProvider` (PrintNode hoy, impresión local mañana) y proveedor fiscal (CAE hoy, CAEA mañana).
5. **Registros de dinero solo de agregado** (ya decidido).

## 5. Decisión (usuario, 2026-11-14)

**Con los celulares como respaldo no se necesita desarrollo extra** para los cortes de internet. Los niveles 2, 3 y 4 quedan descartados por ahora. Los identificadores quedaron decididos: **ULID como clave primaria en todas las tablas** (sección 4, punto 1).

**Otro caso, distinto del corte de internet: que se caiga la plataforma** (Railway). Ahí los celulares no ayudan. Queda un procedimiento en papel para el personal y la carga posterior; el monitoreo avisa apenas pasa (ver `14`, sección 8).

## 5.b. Recomendación original de Claude

1. **Ya mismo:** las decisiones de la sección 4.
2. **Plan de contingencia sin desarrollo:** ante un corte, el equipo trabaja desde los **celulares** y la PC de recepción se conecta al **celular como módem**. Documentarlo como procedimiento para el personal.
3. **Antes de producción:** sugerirle al cliente el nivel 1 (doble conexión con 4G y UPS), que hace lo mismo de forma automática.
4. **Después, solo si hace falta:** el nivel 3 (PWA con copia local y cola) o el nivel 4 (app híbrida). Con los celulares como respaldo, es probable que no haga falta.
