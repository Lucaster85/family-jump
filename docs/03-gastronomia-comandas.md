# Gastronomía y sistema de comandas

> El usuario no tiene experiencia previa con sistemas de comandas. Este documento junta lo explicado en la planificación. Es conocimiento general del rubro, **no validado con el cliente**: hay que observar cómo trabajan realmente (ver `06`).

## 1. Tres conceptos que no hay que confundir

- **Cuenta:** lo que la mesa debe. Está abierta mientras la mesa está ocupada.
- **Comanda:** orden de producción que va a cocina o barra. Una cuenta genera muchas comandas (una por ronda).
- **Comprobante:** el ticket o factura del cobro final.

## 2. Un servicio típico

1. **Se abre la mesa:** el mozo la ocupa y se crea una cuenta abierta.
2. **Se carga el pedido:** productos con modificadores ("sin cebolla", "jugoso"), notas y tiempo o curso (entrada, principal, postre).
3. **Se envía ("marchar"):** el sistema **divide automáticamente por sector de producción** (bebidas a la barra, comida a la cocina). Cada sector recibe solo lo suyo, impreso o en pantalla (KDS).
4. **La cocina produce:** marca cada ítem como en preparación y después listo; el mozo recibe el aviso.
5. **Nuevas rondas:** se suman a la misma cuenta y generan nuevas comandas.
6. **Precuenta:** ticket no fiscal que se lleva a la mesa.
7. **Cobro:** dividir entre comensales, varios medios de pago, propina, comprobante.
8. **Se libera la mesa.**

## 3. Reglas que separan un sistema serio de uno amateur

- **Anular algo ya enviado a cocina exige permiso del encargado y un motivo.** Es el principal control contra robos.
- Marcar un producto sin stock ("86"): deja de ofrecerse.
- Mover ítems entre mesas, transferir una mesa a otro mozo, unir cuentas.
- Tiempos de preparación y alertas de demora.
- Todo auditado: quién cargó, quién anuló, quién cobró.
- Criterio de diseño: "¿puede un mozo o cajero usar esto en pleno rush de un sábado a la noche?".

## 4. Roles típicos

| Rol | Qué puede hacer |
|---|---|
| Mozo | Abre mesas, carga y envía pedidos, pide la precuenta |
| Cajero | Cobra, emite comprobantes, abre y cierra caja |
| Encargado | Autoriza anulaciones y descuentos, mueve mesas, ve reportes del turno |
| Cocina y barra | Solo ven y actualizan sus comandas |
| Admin | Configuración y reportes |

Para el personal se suele usar **ingreso con PIN** de 4 dígitos en una tablet compartida, no email y contraseña. En Family Jump el PIN solo funciona en **dispositivos enrolados** por un encargado (ver `14`, sección 2.3), y los roles y permisos siguen lo definido en `15`.

## 5. Autoservicio vs. mesas: "cuenta abierta"

La duda de las notas originales ("mesa para no cerrar la compra") se resuelve con una **cuenta abierta** que se puede asociar a una mesa **o a la reserva/pulsera de la familia**:
- Los padres piden desde el QR (o en el mostrador) y cada pedido se suma a la cuenta. Pagan al final, en caja o desde el celular.
- Para quien quiere pagar y listo, existe el pedido prepago con número de retiro.
- Se aumenta el consumo (la compra no se cierra) sin depender de tener mozos.

**Actualización (notas del usuario):** la cuenta única solo existe **al pagar la hora de salto en el local** (se pueden sumar combos, comida, medias y bebidas); después, la gastronomía tiene **cuentas propias por mesa**. La cuenta abierta ligada a la reserva queda **sin confirmar**; una mesa se puede vincular al cliente de forma opcional (por ejemplo, para sumar puntos). Ver `04` y `07`.

**Confirmado por el usuario:**
- La comanda de lo vendido en el check-in se genera **al cobrar**. Esa cuenta queda cerrada; para pedir algo más se abre una cuenta nueva en una mesa.
- Las cuentas de mesa se tienen que poder **dividir en varios pagos** (por ejemplo, dos familias en la misma mesa que pagan cada una lo suyo).

## 6. Caja e impresión fiscal

Con **factura electrónica** (recomendado):

```
Caja (navegador) → Servidor → ARCA (WSFE) devuelve el CAE
                        ↓
          Servidor arma el ticket con el QR fiscal
                        ↓
   PrintNode (cliente en la PC del local) → Impresora térmica de caja
```

**Decidido:** la impresión arranca con **PrintNode**, detrás de la interfaz `PrintProvider`; el mismo camino reparte las comandas a las impresoras de cocina y de barra. Un agente propio se evalúa más adelante, solo por costos (ver `12`).

Con **controlador fiscal** (Hasar o Epson 2ª generación) sí haría falta un agente local, porque es la impresora la que emite e informa a ARCA. Solo aplicaría si el régimen de la actividad lo exige: **confirmar con el contador**.

## 7. Qué tiene y qué le falta a menu-qr

menu-qr tiene carta, carrito, pedidos con estado a nivel de orden, caja con sesiones, stock y costeo. **No tiene** mesas, comandas por sector, KDS, modificadores estructurados, estado por ítem, cuentas abiertas, roles de salón, ARCA ni impresión. Detalle en `02-arquitectura.md`.

## 8. Esfuerzo estimado del módulo completo de comandas

Aproximado (semanas de calendario, con Claude escribiendo el código y el usuario revisando):

| Parte | Semanas |
|---|---|
| Cimientos (roles, PIN, `Decimal`, tiempo real) | 1,5–2 |
| Salón: mesas, plano y sectores | 1 |
| Comandas: cuentas abiertas, modificadores, envío por sector, anulaciones, mover, unir y dividir | 2–3 |
| Pantalla de cocina, app de mozo y agente de impresión | 2–2,5 |
| Integración con la caja (cobro, división, propinas) | 1 |
| Facturación con ARCA | 1,5–2,5 |
| **Total** | **9–12** |

Esta estimación se hizo pensando en menu-qr como base. En el proyecto nuevo se espera algo parecido: no hay que ordenar cimientos viejos, pero hay que rehacer (adaptando) carta, caja, stock y proveedores.

## 9. Skill especializada (propuesta)

Crear una **skill de usuario** disponible en este proyecto (y en menu-qr, que ya tiene la semilla en `docs/product-advisor.md`) con:
- glosario y flujos de servicio,
- estados de cuentas, comandas e ítems,
- matriz de roles y permisos,
- particularidades fiscales de Argentina,
- checklist de funcionalidades comparada con la competencia y errores típicos a evitar.

Se prefiere skill sobre agente porque el conocimiento se carga en cualquier sesión; un agente revisor de planes se puede sumar después.

**Fuentes a investigar:** **Vendty** (Colombia; referencia elegida por el usuario por su comodidad, ver `05`), centros de ayuda públicos de Fudo y Maxirest (Argentina), Toast, Square for Restaurants y Lightspeed; documentación de ARCA (manual WSFE, normativa de controladores fiscales) y de impresoras (ESC/POS de Epson, protocolo Hasar 2G).

**Algo que ninguna investigación reemplaza:** pasar un sábado en el local del cliente mirando cómo trabajan caja, cocina y mozos.
