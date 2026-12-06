# Cargar una reserva en recepción

Cuando una familia llega sin reserva (o llama por teléfono), la cargás en **Reservas → Nueva reserva**, o desde el tablero tocando un turno y **Nueva reserva a esta hora** (así ya quedan la fecha y la hora). Es un solo formulario de arriba hacia abajo.

## Los pasos

1. **Cliente:** buscalo por documento, teléfono, email o nombre. Al elegirlo aparece su familia: no hace falta volver a cargar a los chicos. Si es nuevo, tocá **Cliente nuevo** y cargalo sin salir de la pantalla. Si no quiere dar datos, **Sin datos** (el consentimiento de esos chicos se toma en el ingreso).
2. **Qué:** sumá con **+** los saltos (o combos con salto). Abajo, en **Medias y otros**, las medias con su talle.
3. **Cuándo:** el día (hoy, con las flechas pasás a otro) y la **hora**. Cada hora tiene su color (verde libre, naranja casi lleno, rojo completo) y "Quedan N" cuando quedan pocos lugares. El turno que ya empezó se puede vender hasta 20 minutos después (se cambia en la configuración).
4. **Quiénes saltan** (opcional): marcá a los chicos de la familia; se ve si cada uno tiene el consentimiento firmado. Los que no nombres quedan como "sin nombre" y se cargan en el ingreso. Si un chico no tiene la edad del salto ("Lucía tiene 8 años; Kids Zone es de 2 a 6"), aparece el aviso y podés **Seguir igual**.
5. **Resumen:** las líneas con su precio y de dónde sale ("Precio base", "Regla «Sábados»"), las promociones y el **total**. El total lo calcula siempre el sistema. En **Canal y notas** elegís si fue por **Teléfono o WhatsApp** y dejás una nota interna.
6. Tocá **Confirmar reserva**.

Aparece el **código** de la reserva y "A cobrar $X en el local": la reserva queda **confirmada** (el lugar está asegurado) y se cobra en el local. Tocar dos veces **Confirmar** carga una sola reserva.

## El detalle de la reserva

Desde el tablero (o con el buscador) abrís una reserva: su estado, el día y la hora, la zona, los productos, las personas, el responsable (con enlace a su ficha), **lo que falta cobrar** ("A cobrar $X", "Pagada", "A devolver $X" o "Sin cargo") y, plegados, sus documentos (ventas y notas de crédito), las notas internas y el código QR. Ahí podés **cambiar quiénes saltan** y las notas mientras la reserva no esté cancelada ni vencida.

<!-- ref: src/core/bookings/service.ts, src/core/bookings/rules.ts, src/core/bookings/detail.ts, src/modules/bookings/actions/reception-actions.ts, src/modules/bookings/components/reception-form.tsx, src/modules/bookings/components/booking-detail.tsx, src/app/admin/reservas/nueva/page.tsx, src/app/admin/reservas/[code]/page.tsx, src/ui/quantity-stepper.tsx, src/ui/slot-picker.tsx -->
