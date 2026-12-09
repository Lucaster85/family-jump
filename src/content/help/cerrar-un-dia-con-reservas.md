# Cerrar un día con reservas

Para cuando hay que cerrar un día, o unas horas, que **ya tienen reservas** (un corte de luz, un evento, un feriado que se decidió tarde). Lo hacen el admin y el encargado, desde **Reservas → Cerrar un día**.

## Los cuatro pasos

1. **Qué se cierra:** la fecha, todo el día o un horario, todas las zonas o una, y el **motivo** (lo ven los clientes). Tocá **Ver las reservas afectadas**.
2. **Reservas afectadas:** quién reservó, cuántos son y si está pagada. Tocá **Cerrar el día** (o **Cerrar ese tramo**): desde ese momento no se venden más.
3. **Qué hacer con las reservas:**
   - **Pasarlas a otro día:** elegí el día; cada una va a la misma hora y zona si hay lugar. Las que no entran quedan en la lista con el motivo: podés probar con otro día, o entrar a cada una y usar **Reprogramar**.
   - **Cancelarlas:** las pagadas quedan **a devolver**.
4. **Avisar:** si hay servicio de email, el aviso sale solo. Si no, o si el cliente no tiene email, tocá **Avisar por WhatsApp** en cada una; queda marcada al tocarla.

Cerrar **todo el día en todas las zonas** lo deja como día especial **Cerrado** en **Feriados y días especiales**. Un horario o una sola zona queda como **bloqueo** en **Bloqueos**. Para volver a abrir, sacá el día especial o levantá el bloqueo (las reservas que ya pasaste o cancelaste no vuelven solas).

Al pasar una reserva valen las reglas de siempre de reprogramar: si ya estaba pagada y en el nuevo día cuesta más, queda **a cobrar** la diferencia en el local. Si querés bonificarla, entrá a la reserva y usá **Hacer un descuento** por ese monto (con el motivo; según tu tope puede pedir la autorización de otra persona).

Si llegaste desde un aviso de **horarios** o de un **bloqueo** que dejó reservas excedidas, la fecha ya viene puesta.

<!-- ref: src/core/bookings/closing.ts, src/modules/bookings/actions/closing-actions.ts, src/modules/bookings/components/closing-wizard.tsx, src/app/admin/reservas/cierre/page.tsx -->
