# La reserva online

Los clientes reservan solos desde la web, en **Reservar** (`/reservar`). Se ve la disponibilidad sin entrar; para reservar, el cliente **entra con su cuenta** (Google o su usuario).

## Cómo la ve el cliente

1. **¿Qué querés reservar?** Los saltos y combos con salto que se venden en la web, con "Desde $X".
2. **¿Qué día?** Un calendario: los días con lugar en verde, los que tienen pocos lugares en naranja.
3. **¿A qué hora?** Cada hora con su color, "Quedan N" cuando quedan 10 o menos y **el total de esa hora** (el precio cambia por día, horario y promociones).
4. **¿Sumás medias?** Por cantidad; el talle lo elige al llegar.
5. Si no entró, **entra con su cuenta** (lo que eligió queda guardado en su navegador).
6. **¿Quiénes saltan?** Es opcional: elige a los chicos de su familia o lo dice en recepción.
7. **Resumen** y **Reservar y pagar**.

La web nunca muestra cuántos reservaron, ni nombres, ni la capacidad: solo los colores y "Quedan N".

## Cuánto se retiene

Al tocar **Reservar y pagar**, el lugar queda **retenido 15 minutos** (se cambia en **Configuración → Datos y marca → Reservas**) mientras el cliente paga. En el tablero se ve con el estado "Esperando el pago". Si no paga a tiempo, la reserva **vence** y los lugares se liberan solos. El cliente ve la cuenta regresiva ("Tenés 14:32 para pagar") y puede volver a pagar o **soltar** la reserva.

Para cuidar el aforo de robots y abusos: cada cliente puede tener hasta **2 reservas esperando el pago**, hay un límite de intentos por cliente y por conexión, y por la web se reservan hasta **20 personas** (más, por WhatsApp o en el local).

## Cuando se paga

La reserva queda **confirmada** y aparece en el tablero como "Pagada". El cliente ve el código, el QR, el día, la hora y "Llegá N minutos antes", y si a algún chico le falta firmar el consentimiento, el botón para firmarlo.

## Un pago "a devolver"

Si el pago llega **después** de que venció la retención y el lugar ya se vendió, el sistema registra el cobro y la venta, y la **acredita** ("Sin lugar al llegar el pago"): la reserva queda vencida con **"A devolver $X"**. Mientras no esté conectado Mercado Pago, la devolución se hace a mano: avisale al cliente y devolvé el importe.

## Si no se ofrece

Sin el pago online configurado (o con el módulo de reservas apagado), **Reservar** muestra "Por ahora reservá por WhatsApp o en el local", con el WhatsApp del negocio. El botón **Reservar** de la web lleva a la dirección cargada en **Datos y marca → Web pública**; si está vacía y la reserva online está disponible, lleva a `/reservar`.

<!-- ref: src/core/bookings/web.ts, src/core/bookings/payment.ts, src/core/providers/payments/index.ts, src/modules/bookings/actions/web-actions.ts, src/modules/bookings/components/web-booking-flow.tsx, src/modules/bookings/components/web-booking-done.tsx, src/app/(public)/reservar/page.tsx, src/app/(public)/reservar/listo/[code]/page.tsx, src/modules/web/public-site.ts -->
