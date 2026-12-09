# Cancelar o reprogramar una reserva

Se hace desde el **detalle de la reserva**: buscala en **Reservas** por su código o el nombre del responsable. Lo pueden hacer el admin, el encargado y recepción (en un puesto, con su PIN).

## Cambiar el día u hora

1. Tocá **Reprogramar**.
2. Elegí el día con las flechas y después la hora. Cada hora dice cuánto cambia el precio: **Mismo precio**, **+$ 2.000** o **−$ 1.000**. Las que no tienen lugar aparecen apagadas.
3. Tocá **Cambiar**.

La reserva conserva los productos, las personas, quiénes saltan y los descuentos que tenía. Solo se reprograman las reservas **confirmadas**.

Qué pasa con la plata:

- **No había pagado nada:** se anula la venta con una nota de crédito y se hace una venta nueva con el precio de la hora nueva.
- **Ya pagó y ahora cuesta más:** queda **A cobrar** la diferencia, en el local (se puede bonificar con **Hacer un descuento**).
- **Ya pagó y cuesta igual o menos:** no se hace ningún movimiento y no se devuelve la diferencia.

## Cancelar

1. Tocá **Cancelar**.
2. Escribí el **motivo** (es obligatorio y **el cliente lo ve** en sus reservas).
3. Confirmá con **Cancelar la reserva**.

Los lugares quedan libres y la venta se anula con una **nota de crédito**: la venta original no se borra ni se cambia. Si no había pagado, queda **Sin cargo**; si había pagado, queda **A devolver** (la devolución se hace por fuera del sistema por ahora).

## Lo que puede hacer el cliente solo

Desde **Mis reservas** puede **cambiar el día u hora** (no cancelar) si la reserva está pagada, con la anticipación y la cantidad de veces que fija la configuración de reservas, y solo a un horario que no cueste más. Para lo demás, tiene que escribir.

Todo queda en la **auditoría**, con el antes y el después.

<!-- ref: src/core/bookings/changes.ts, src/modules/bookings/actions/change-actions.ts, src/modules/bookings/actions/portal-actions.ts, src/modules/bookings/components/booking-changes.tsx, src/app/admin/reservas/[code]/page.tsx -->
