# Avisos a los clientes

## Qué sale solo por email

Solo a las reservas con un **responsable que tenga email**:

- **Confirmación:** al cargarla en recepción o al aprobarse el pago en la web. Lleva el código, el día, la hora, lo que reservó, cuántos minutos antes llegar, los consentimientos que faltan firmar y un enlace a su reserva.
- **Recordatorio:** lo mismo, unas horas antes de la visita (24 por defecto; se cambia en la configuración de reservas). Si la reserva se carga con menos anticipación, no sale.
- **Cambio de día u hora:** al reprogramarla (el recordatorio pasa a la nueva hora).
- **Cancelación:** al cancelarla (el recordatorio se descarta).

**Mientras no haya un servicio de email contratado, estos avisos no salen:** quedan registrados como no enviados. El cliente igual ve su reserva y su código en **Mis reservas**.

## Avisar por WhatsApp

En el detalle de la reserva, si el responsable tiene teléfono, **Avisar por WhatsApp** abre WhatsApp con el mensaje ya escrito (día, hora, código y llegada; o la cancelación). Solo falta tocar enviar. Queda registrado que se abrió.

El número sale de la ficha del cliente: si está mal, corregilo ahí.

<!-- ref: src/core/bookings/notices.ts, src/core/email/templates.ts, src/modules/bookings/actions/notice-actions.ts, src/modules/bookings/components/whatsapp-notice.tsx, src/app/admin/reservas/[code]/page.tsx -->
