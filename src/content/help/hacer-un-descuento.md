# Hacer un descuento

Un descuento inmediato se hace en el momento, en recepción: por un cumpleaños, una demora, un cliente frecuente. Siempre queda a la vista el **precio de lista** (tachado), el **motivo**, **quién lo hizo** y **quién lo autorizó**.

## Hacerlo

1. En el resumen de **Nueva reserva** (o en el detalle de una reserva confirmada con algo por cobrar), tocá **Hacer un descuento**.
2. Elegí **A toda la reserva** o una línea.
3. **Porcentaje** o **Monto**, y el valor.
4. El **motivo** (obligatorio).
5. Vas a ver el resultado, por ejemplo "$ 20.000 → $ 18.000 · 10 %". Tocá **Aplicar descuento**.

Un descuento a toda la reserva se reparte entre las líneas en proporción a lo que cuesta cada una. Ejemplo: 3 entradas de $ 10.000 con un 3x2 (quedan $ 20.000) y 10 % a toda la reserva: $ 2.000 menos, $ 1.000 en cada entrada que se paga; total $ 18.000. Se puede sumar un descuento a una línea y uno a toda la reserva; un segundo descuento a toda la reserva reemplaza al anterior.

## Topes por rol

Cada rol tiene un **tope** de descuento (en porcentaje): por defecto **recepción 10 %**, **encargado 30 %** y **admin 100 %**. Se cambia por rol en **Roles** y por persona en **Personal → Permisos extra** (vale el mayor). Un monto también cuenta como porcentaje: $ 5.000 sobre una entrada de $ 10.000 es 50 %.

Si el descuento supera tu tope, aparece **"Necesitás la autorización de alguien con un tope mayor"**: alguien con un tope suficiente elige su nombre e ingresa su **PIN** en el puesto. Por ejemplo, recepción carga 15 % y lo autoriza el encargado (30 %); un 50 % solo lo autoriza el admin.

## Después de cargar la reserva

En el detalle de una reserva **confirmada** también podés hacer un descuento: el sistema deja una **nota de crédito** de la venta anterior y una **venta nueva** con el descuento (las ventas nunca se modifican).

Si la reserva **ya tiene cobros**, el descuento llega como mucho hasta **lo que falta cobrar**: sirve, por ejemplo, para bonificar la diferencia de una reserva pagada que se pasó a un día más caro. Una reserva totalmente pagada no se descuenta (no se genera plata para devolver).

El tope se mide sobre el total de la reserva: bonificar $ 10.000 de una de $ 20.000 es un 50 %.

Todo descuento queda en la **auditoría**: quién, quién autorizó, motivo, porcentaje y monto.

<!-- ref: src/core/sales/discounts.ts, src/core/bookings/rebill.ts, src/modules/_shared/action.ts, src/modules/bookings/actions/discount-actions.ts, src/modules/bookings/actions/reception-actions.ts, src/modules/bookings/discount-helpers.ts, src/modules/bookings/components/discount-sheet.tsx, src/modules/bookings/components/reception-form.tsx, src/modules/bookings/components/booking-detail.tsx, src/core/auth/permissions.ts, src/core/staff/permissions.ts -->
