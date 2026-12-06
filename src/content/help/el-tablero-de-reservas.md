# El tablero de reservas

**Reservas** es la primera entrada del menú: el tablero muestra, en vivo, cuánta gente hay reservada en cada turno de cada zona. Se actualiza solo cada pocos segundos.

## Las tres vistas

- **Día** (la que se abre): con las flechas pasás al **día anterior** o al **siguiente**; tocando la fecha elegís otra, y **Hoy** te trae de vuelta. En la tablet y la computadora ves una columna por zona; en el celular, una zona por vez (elegila arriba).
- **Semana:** una grilla con los días de la semana y los turnos de cada día, en colores. Tocá un día para verlo en **Día**.
- **Ahora:** por zona, el turno en curso y el próximo, con números grandes ("42 de 60").

## Qué quiere decir cada turno

Cada turno muestra su horario ("15:00 a 15:50": el salto termina antes de la hora siguiente por el recambio), una **barra** con lo reservado y la capacidad ("42 de 60") y su **color**:

- **Verde:** libre.
- **Naranja:** casi lleno (queda el 25 % o menos).
- **Rojo:** completo.
- **Gris:** bloqueado (la parte bloqueada va rayada en la barra).
- **Gris rayado:** fuera de horario (el turno quedó afuera de un horario nuevo y tiene reservas).

Si hay un bloqueo, abajo dice "Bloqueo: Cumpleaños privado".

## Ver las reservas de un turno

Tocá el turno: se abren sus reservas, cada una con su **código**, el **responsable** (o "Sin datos"), las personas, los productos, el estado y lo que falta cobrar ("A cobrar $ 20.000", "Pagada"). Tocá una para ver su detalle. Desde ahí también podés **Bloquear** ese turno (si tenés el permiso).

## Buscar una reserva

Arriba, en **Buscar por código o cliente**, escribí el código de la reserva o el nombre, el documento o el teléfono del responsable. Aparecen primero las próximas y después las pasadas.

## Sin conexión

Arriba dice "Actualizado hace 5 s". Si se corta internet, aparece la franja roja **"Sin conexión: lo que ves puede estar viejo"**: lo que ves es de la última vez que se actualizó. Cuando vuelve la conexión, el tablero se actualiza solo.

<!-- ref: src/core/bookings/board.ts, src/core/bookings/availability.ts, src/modules/bookings/actions/board-actions.ts, src/modules/bookings/components/booking-board.tsx, src/app/admin/reservas/page.tsx, src/ui/use-live-query.ts, src/ui/live-status.tsx, src/ui/occupancy-bar.tsx, src/ui/heat-grid.tsx, src/ui/day-navigator.tsx -->
