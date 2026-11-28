# Facturación y contabilidad

## 1. Principio: un solo registro de ventas

El sistema registra **todas** las ventas. Cada venta se cobra siempre igual; el **comprobante** va aparte y puede ser:

- **Fiscal**: con CAE de ARCA.
- **Interno** (no fiscal): para cobrar sin emitir factura legal, algo que en Argentina ocurre en la práctica.

Un comprobante interno **se puede facturar más adelante** (por ejemplo, si el cliente vuelve a pedir la factura).

No se construyen mecanismos pensados para ocultar información (borrado de ventas, "modo inspección", doble base). Más allá de lo legal, un único registro es lo que hace que caja, stock y reportes cierren. El criterio de qué se factura y qué no se define con el contador.

**Con qué medios de pago se puede cobrar sin comprobante fiscal (decidido por el usuario el 2026-11-14, pedido explícito del cliente): efectivo y débito.**
- Es **configuración de negocio**: una lista de medios de pago que admiten comprobante interno. Por defecto, efectivo y débito; el resto (crédito, Mercado Pago, transferencia) exige comprobante fiscal.
- Elegir "sin factura" al cobrar requiere un **permiso** propio, y ver el reporte de lo cobrado sin factura, otro (ver `15`).
- Nota de Claude, para que el cliente lo vea con su contador: los cobros con débito los informa el procesador a ARCA, a diferencia del efectivo.

**El comprobante va atado al cobro.** Con seña y saldo hay dos cobros y, en principio, un comprobante por cada uno (**a confirmar con el contador**). En el modelo, cada comprobante registra qué pagos documenta (`09`, sección 8.4).

## 2. Tres totales en caja y reportes

El usuario necesita diferenciar en reportes, como flujos separados:
1. **Total cobrado.**
2. **Facturado** (el que generó IVA).
3. **Cobrado sin factura** (lo que el usuario llamó "en negro").

Estos totales se cruzan por unidad de negocio, caja, turno y medio de pago.

- Un comprobante interno que después se factura pasa a "reemplazado" y deja de contar en el tercer total: no se cuenta dos veces.
- Los canjes de gift card y de puntos **no entran en "total cobrado"**: ese ingreso ya se contó cuando se vendió la gift card.
- Los totales "del día" usan la **fecha local** de la venta, no la hora en UTC.

## 3. Comprobantes

- Al inicio: **consumidor final**. Si el emisor es Responsable Inscripto, a consumidor final se le emite **factura B**; si es monotributista, **factura C**. El tipo de comprobante es **configurable**, así el diseño no cambia según la condición fiscal.
- **Condición fiscal del emisor: pendiente de confirmar.**
- **Factura A: se tiene que poder emitir** cuando un cliente la pide (empresas, escuelas, contingentes). Entra en el alcance de la facturación, no queda para después. Notas de crédito también.
- Integración con ARCA mediante el web service **WSFE** (devuelve el CAE), QR fiscal en el ticket y notas de crédito. Para después (no están en el bloque C): consulta de padrón por CUIT para completar datos de una factura A, constatación de comprobantes de proveedores y Libro IVA Ventas e IVA Compras exportable para el contador. Detalle de la integración en la sección 10.
- La facturación va **detrás de una interfaz** con ARCA como primera implementación.
- Factura electrónica (WSFE), con el ticket impreso por PrintNode, es lo recomendado frente a controlador fiscal. **A confirmar con el contador.**
- La emisión se ordena por punto de venta y tipo de comprobante; el certificado tiene alerta de vencimiento (ver `14`, sección 6).

## 4. Contabilidad por unidad de negocio

Cada producto lleva una **unidad de negocio**: Salto, Gastronomía, Eventos, Tienda (medias, merchandising), Vouchers.

```
Venta #1234 (familia Pérez)
 ├─ 2x Salto 60 min     → Salto
 ├─ 2x Medias           → Tienda
 ├─ 1x Hamburguesa      → Gastronomía
 └─ 2x Gaseosa          → Gastronomía
Pago: Mercado Pago → caja del turno
Comprobante: Factura B / interno
```

Reportes que salen de esto: ventas por unidad y totales, facturado vs. no facturado por unidad, y **costos por unidad** (las compras a proveedores se etiquetan: insumos de cocina → Gastronomía, medias → Tienda) para obtener un resultado por unidad de negocio y el total del negocio.

## 5. Puntos de cobro (cajas) configurables

Según las notas del usuario, el esquema es **mixto**: al pagar la hora de salto en el local se puede sumar comida, bebidas, combos y medias en **una sola cuenta**; después, la gastronomía tiene **cuentas propias por mesa**. Falta confirmar con el cliente cuántas cajas físicas y arqueos hay. **Es configuración, no arquitectura.** El modelo tiene **puntos de cobro**, y cada uno define qué puede cobrar; algunas ventas, como la del check-in, pueden incluir ítems de otras unidades de negocio.

- **Escenario "cuentas separadas":** Caja Recepción cobra Salto, Tienda y Vouchers (más los ítems de comida y bebida que se sumen en el check-in); Caja Gastronomía cobra las cuentas de mesa. Cada caja con su apertura, cierre y arqueo, y posiblemente su propio punto de venta en ARCA.
- **Escenario "cobro unificado":** una sola caja que cobra todo, o la cuenta de comida cargada a la reserva.

En ambos casos la contabilidad general sale completa (misma base) y los puntos de fidelización suman igual porque el cliente es el mismo. Si el cliente empieza separado y luego quiere unificar, se cambia configuración, no código.

## 6. Por qué no dos sistemas

Si menu-qr y el parque fueran sistemas separados con bases separadas, habría que elegir un único dueño de la plata y que el otro le informe todo (con problemas de sincronización de productos y precios, duplicados y cortes de conexión), o bien tener dos cajas, dos arqueos y probablemente dos puntos de venta en ARCA, que es justo lo que el cliente tiene hoy. Por eso se recomienda una sola plataforma con núcleo + módulos.

## 7. Notas de modelado (para la etapa 2)

- Montos con `Decimal` (no `Float`); moneda y alícuotas de IVA configurables.
- Venta/cuenta, ítem de venta (con unidad de negocio y precio al momento), pago, comprobante (fiscal o interno, con estado y vínculo opcional a una factura posterior), caja/punto de cobro, sesión de caja, movimiento de caja.
- Auditoría de anulaciones, descuentos y correcciones.

## 8. Salidas sin cobro (cortesías, comandas erróneas, consumo interno)

Son distintas de la "venta sin factura":

| | Se cobra | Entra a la caja | Tiene CAE | Descuenta stock |
|---|---|---|---|---|
| Venta con factura | Sí | Sí | Sí | Sí |
| Venta sin factura (comprobante interno) | Sí | Sí | No | Sí |
| Cortesía, comanda errónea o consumo interno | **No** | **No** | No | Sí |

- Se registran siempre, con motivo, autorización de encargado y auditoría; no afectan la caja diaria pero sí el stock y los reportes de costo.
- Cada una deja un reporte propio: costo de cortesías, errores por mozo y sector, y **saldo por persona** en las mesas internas (socios, dueños, empleados).
- Detalle y preguntas pendientes en `07`.

## 9. Gift cards y división de cuentas

- **Gift cards (decidido por el usuario):** se registran como **ingreso al momento de la compra** (entra a la caja y se factura si corresponde). El canje no genera un nuevo ingreso: solo consume lo que la gift card representa.
  - Si la gift card es **por producto** ("1 hora de salto"), el canje deja esa línea sin cobro.
  - Si es **por monto**, el canje es un **medio de pago** que cancela parte de la venta sin contar como ingreso ni pasar por la caja (`09`, secciones 2.7 y 8.5).
  - **A confirmar con el contador:** si se factura al venderla o al canjearla, según el tipo.
- **División de cuentas de mesa:** una cuenta se divide en varios cobros (por ejemplo, dos familias en la misma mesa). Cada cobro tiene sus medios de pago y, según la inferencia de Claude a confirmar, su propio comprobante (fiscal o interno). Formas de dividir a confirmar: por ítems, en partes iguales o por monto.
- **Cuenta del check-in:** es una venta que se cierra al cobrar; los ítems de comida generan comanda en ese momento.

## 10. Integración con ARCA: lo que hay que respetar

> Sumado el 2026-11-15, después de revisar el plan de ARCA de conmomet (otro sistema propio, solo como referencia de experiencia). **Propuesta de Claude, confirmada por el usuario el 2026-11-15.** Los datos técnicos de ARCA marcados "según conmomet" salen de ese plan y **se verifican en homologación** antes de darlos por ciertos. Esto es la base del plan de ejecución del bloque C, que todavía no está escrito.

### 10.1. En qué se parece y en qué no

| | conmomet | Family Jump |
|---|---|---|
| A quién factura | Empresas: Factura A y factura de crédito MiPyME | Consumidor final (B o C), y Factura A cuando la piden |
| Cuándo se emite | Una persona arma un borrador y aprieta "Emitir" | **Sola, al cobrar**, en la web y en la caja |
| Volumen | Pocas facturas grandes | Muchas facturas chicas, varias a la vez un sábado |
| Moneda | Pesos y dólares | **Solo pesos** |

Consecuencia: acá no hay una persona mirando cada emisión. **Todo lo que en conmomet se resuelve con un botón ("Verificar en ARCA"), acá lo tiene que resolver sola una tarea en segundo plano.**

### 10.2. Lo que se nos había pasado

**Ingreso a ARCA (el "ticket")**

1. Para facturar hay que pedir primero un ticket de acceso, que **vale 12 horas**. ARCA **rechaza un ticket nuevo si ya hay uno vigente** (según conmomet). Railway reinicia los contenedores y nosotros tenemos dos servicios que facturan (`web` y `worker`): si cada uno pidiera el suyo, uno fallaría.
   - El ticket se **guarda en la base** y lo comparten los dos servicios (tabla `fiscal_tokens`, por ambiente, CUIT y servicio).
   - Pedirlo se hace **de a uno**, con bloqueo, y se renueva unos minutos antes de vencer.
2. **El ticket es una credencial:** con él y el CUIT se puede facturar durante 12 horas sin el certificado. Se guarda **cifrado**, nunca sale por una pantalla ni por un registro, y así tampoco queda legible en los backups.

**Emisión sin duplicar** (precisa `09`, sección 2.8)

3. "Consultar el último autorizado" no alcanza: otro comprobante pudo haber salido en el medio. El orden correcto es:
   1. Marcar el comprobante como **"autorizando"**, de forma que un segundo intento pierda.
   2. Bloquear la numeración de ese punto de venta y tipo de comprobante.
   3. Pedirle a ARCA el último número, **reservar el siguiente y guardarlo antes de pedir el CAE**.
   4. Si ARCA aprueba, guardar el CAE. Si rechaza, el número no se usó: queda rechazado con su motivo.
   5. Si se corta, el comprobante queda "autorizando" con su número reservado. **Nunca se reintenta a ciegas:** una tarea le pregunta a ARCA por **ese número** y compara total, documento y fecha. Si existe, completa el CAE; si no, vuelve a intentar.
4. Las llamadas a ARCA llevan un **tiempo máximo de espera** (30 segundos).
5. La numeración es por punto de venta **y tipo de comprobante**: una factura B y una nota de crédito B tienen numeraciones separadas. La clave única del comprobante lo tiene que reflejar.

**Fechas**

6. La fecha del comprobante es la **de Argentina**, no la del servidor. Railway corre en otro huso: después de las 21:00 "hoy" ya sería mañana.
7. ARCA rechaza fechas fuera de rango (según conmomet, **5 días** para productos y **10** para servicios) y fechas **anteriores al último comprobante** de ese punto de venta y tipo. Para nosotros importa en dos casos: cuando un comprobante interno se factura días después, y cuando ARCA estuvo caída. En los dos, el comprobante sale con **la fecha del día en que se emite**, no la de la venta. Por eso los pendientes se emiten **en orden**.
8. **Concepto:** la hora de salto es un **servicio**, las medias son un **producto**, y una venta con las dos cosas es "ambos". Con servicios, ARCA exige además el **período del servicio** y el **vencimiento del pago** (según conmomet). No lo teníamos previsto.

**Datos del comprobante**

9. La **condición frente al IVA de quien recibe** es un dato obligatorio en cada pedido, también para consumidor final (según conmomet, desde el 1/12/2026). Nace incluido.
10. **Datos congelados:** al autorizar se guarda una copia de los datos del **emisor** y del receptor. El ticket y el PDF se arman solo desde esa copia: si el negocio cambia de domicilio, una factura vieja no cambia. Teníamos la copia del receptor, no la del emisor.
11. Cada comprobante guarda **en qué ambiente se emitió**. Lo emitido en homologación lleva la marca **"HOMOLOGACIÓN – SIN VALIDEZ FISCAL"** en el ticket y en el PDF, para que una prueba nunca parezca una factura real.
12. Los **códigos de ARCA** (tipos de comprobante, de documento, alícuotas, condiciones de IVA) se leen de las tablas que ofrece el propio servicio y se verifican en homologación. No se escriben de memoria.
13. **Comprobante de una compra por la web:** quien compra online no recibe un ticket impreso. Necesita ver y descargar su comprobante desde su cuenta, con el QR fiscal.

**Certificado y ambiente**

14. El ambiente (homologación o producción) va por **variable de entorno**, no en la base: viaja siempre junto con su certificado. **Sin esa variable, la facturación queda apagada.** El ambiente de test nunca apunta a producción.
15. El certificado y la clave se cargan **en base64**, en una sola línea, porque las pantallas de variables rompen los saltos de línea. Nunca van en la imagen ni en el repositorio; se suman `*.key`, `*.crt` y `*.csr` a los archivos que se ignoran.
16. Al arrancar se comprueba que la clave corresponda al certificado y que no esté vencido. **Quien ejecuta nunca lee ni copia la clave privada:** la carga el usuario.
17. Si el CUIT configurado no coincide con el del negocio, en homologación solo avisa (es normal probar con otro CUIT); **en producción no deja emitir**.
18. Una pantalla **"Probar conexión"** para el superadmin: estado del servicio, puntos de venta, último número autorizado y vencimiento del certificado.
19. **Problema conocido de conexión** (según conmomet, todavía sin verificar por nosotros): los servidores de ARCA usan un cifrado viejo y las versiones actuales de Node lo rechazan al conectar.
    - **Subir la versión de Node no lo resuelve:** es al revés. Cada versión nueva es más estricta con el cifrado; las viejas eran las que lo aceptaban.
    - Se resuelve en el código, con una configuración de conexión más permisiva **solo para las llamadas a ARCA**. El resto de la app (Mercado Pago, almacenamiento, todo lo demás) sigue con el control completo. Nunca se desactiva la verificación de certificados.
    - **Producción sigue siendo solo Docker; no cambia nada de cómo se despliega.** "Probarlo dentro de la imagen" significa que la prueba de conexión se hace en el ambiente de test de Railway, que corre la misma imagen, y no solo en la computadora de desarrollo, donde podría funcionar aunque en la imagen falle.
    - Se sabe si el problema existe en la primera prueba de conexión: si conecta sin tocar nada, no se hace nada.

**Qué no se guarda**

20. El pedido y la respuesta de ARCA que guardamos en cada comprobante **no incluyen el ticket ni la firma**. Tampoco van al registro de errores.

### 10.3. Punto de venta: un trámite que faltaba

Los puntos de venta **los da de alta el cliente en ARCA**. Solo sirven por sistema los de tipo **"web services"**: el que hoy use para facturar a mano o con otro programa **no sirve**, hay que crear uno nuevo, con numeración propia desde 1 (según conmomet). Se suma a los trámites de la semana 1 (`18`).

En homologación no hay puntos de venta dados de alta: se acepta cualquier número, así que ahí la validación solo avisa.

### 10.4. Lo que no aplica o queda afuera

- **Dólares:** no. Solo pesos.
- **Borrador y botón "Emitir":** no. La emisión es automática.
- **Factura de crédito MiPyME:** no se desarrolla. Caso a conocer: si una empresa grande pide Factura A por un monto alto (un evento corporativo), ARCA puede exigir factura de crédito y rechazar la A. El sistema muestra el motivo y esa factura se hace a mano en la web de ARCA.
- **Consulta del padrón por CUIT**, **constatación de comprobantes de proveedores** y **Libro IVA**: estaban nombrados en la sección 3, pero **no están en el bloque C**. Quedan para después; conmomet también dejó el padrón para más adelante. Los datos de una Factura A se cargan a mano.

### 10.5. Dos puntos propios del consumidor final, a verificar con el contador

No salen de conmomet (ellos no facturan a consumidor final) y **no los verifiqué**:

1. **Tope para facturar sin identificar al comprador:** por encima de cierto monto, la factura a consumidor final tiene que llevar el documento de quien compra. Un cumpleaños puede superarlo. Como el sistema ya tiene el DNI del responsable, lo manda siempre que lo tenga.
2. **IVA discriminado en la factura a consumidor final** (régimen de transparencia fiscal): que el ticket y el PDF muestren el IVA contenido.

### 10.6. Primer riesgo a despejar

Apenas haya certificado de homologación, probar **qué tipos de comprobante deja emitir**. Depende de la condición fiscal del CUIT con el que se prueba: si el CUIT de prueba es monotributista, no se va a poder probar la Factura A ni la B. Si pasa eso, hace falta un certificado de homologación del propio cliente.

### 10.7. El cliente ya factura por web service (dato del usuario, 2026-11-15)

- **El certificado de homologación para las pruebas ya existe**, en `/Users/lucascastro/.arca`. Quien ejecuta no lee ni copia la clave privada: el usuario carga las variables.
- **El cliente ya emite desde un web service** con su sistema actual, así que ya tiene punto de venta de ese tipo y certificado funcionando. Conseguir otros no es un problema.
- **Puede necesitar emitir Factura A.** Ya estaba en el alcance del bloque C (decidido: "factura A cuando un cliente la pida"), junto con B o C y sus notas de crédito. Los datos de quien la pide se guardan en `billing_profiles`. Que ya emita por web service y pueda emitir A indica que es Responsable Inscripto; lo confirma el contador (`18`, punto 1.4).

**Punto de venta y certificado: propios o los que ya usa el sistema actual.** El usuario lo resuelve con el contador del cliente cuando haga falta; **no es determinante para el plan** (2026-11-15). El sistema funciona con cualquiera de las dos opciones. Recomendación de Claude, para tener en cuenta en ese momento: **propios**, por lo siguiente.

- Durante la convivencia, la gastronomía sigue facturando con el sistema actual. Si los dos sistemas usaran **el mismo punto de venta**, compartirían la numeración: los dos pedirían "el último número" y tratarían de usar el siguiente, y ARCA rechazaría a uno. Con un punto de venta propio, cada sistema numera por su lado.
- Con **el mismo certificado** pasa algo parecido con el ticket de acceso: si ARCA no entrega un ticket nuevo mientras hay uno vigente (sección 10.2, punto 1), los dos sistemas se lo pisarían. Un CUIT puede tener varios certificados.
- Cuando el sistema actual se dé de baja, se puede seguir con el punto de venta propio; no hace falta volver al anterior.

### 10.8. Librería

Propuesta: un **cliente propio** para ARCA, como decidió conmomet, en lugar de un paquete de terceros. Si conmomet implementa primero, se aprovecha esa experiencia (sin copiar código).

