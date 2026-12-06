# Bloquear franjas

Un **bloqueo** saca lugares de la venta: un cumpleaños privado que ocupa parte de la zona, una cama en mantenimiento, un día que cerrás una zona. Lo cargás en **Reservas → Bloqueos**.

## Cargar un bloqueo

1. Tocá **Nuevo bloqueo**.
2. Elegí la **zona** (o **Todas las zonas**).
3. Las fechas **desde** y **hasta** (hasta 31 días).
4. El **horario**: **Todo el día**, o desde y hasta. Bloquea los turnos que **empiezan** desde la hora de inicio y antes de la de fin: "de 15 a 17" bloquea los turnos de 15 y de 16.
5. **Qué hace:**
   - **Cerrar:** el turno no se vende.
   - **Restar lugares:** cuántos lugares se sacan. Por ejemplo, 20 lugares en un turno de 60 dejan 40 a la venta.
6. El **motivo** ("Cumpleaños privado") y **Guardar**.

Si el turno ya tiene más reservas que los lugares que quedan, el bloqueo se guarda igual y aparece el aviso **"N franjas quedan con más reservas que lugares"**: esas reservas siguen en pie y las resolvés vos (avisar, pasarlas a otro turno o cancelarlas).

## Levantar un bloqueo

En la lista, tocá **Levantar** y confirmá: los lugares vuelven a venderse enseguida. Con el filtro **Levantados** ves los que ya levantaste.

Cada bloqueo que se carga o se levanta queda en la **auditoría**, con quién lo hizo. Lo pueden hacer el admin y el encargado (también desde un puesto del local con su PIN).

<!-- ref: src/core/bookings/blocks.ts, src/core/bookings/block-service.ts, src/core/bookings/slots.ts, src/core/bookings/sync.ts, src/modules/bookings/actions/block-actions.ts, src/modules/bookings/components/blocks-manager.tsx, src/app/admin/reservas/bloqueos/page.tsx -->
