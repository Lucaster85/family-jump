# Horarios de apertura

Acá cargás **cuándo abre cada sede**, día por día. Es el horario habitual de la semana: los feriados y los días especiales se cargan aparte (ver "Feriados y días especiales").

Necesitás el permiso **Configuración del negocio**.

## Cargar los horarios de la semana

1. Entrá a **Más → Configuración → Horarios**. Si tenés más de una sede, elegí la que querés arriba.
2. Vas a ver **siete tarjetas**, una por día, con su horario o la palabra **Cerrado**.
3. Tocá un día.
4. Cargá **Abre** y **Cierra**. Si el local abre en dos tandas (por ejemplo, de mañana y de tarde), tocá **Agregar tramo** y cargá la segunda.
5. Tocá **Guardar**.

Para dejar un día **cerrado**, tocá el día y después **Marcar cerrado**. **Un día sin horarios está cerrado.**

## Reglas

- La hora de cierre tiene que ser **posterior** a la de apertura.
- Los tramos de un mismo día **no se pueden pisar**.
- Si necesitás un horario distinto un día puntual (un feriado, una fiesta, un cierre por obra), no cambies el horario de la semana: cargalo en **Feriados y días especiales**.

## Las sedes

En **Más → Configuración → Sedes** cargás los datos de cada local: nombre, dirección, teléfono y zona horaria (por defecto, Buenos Aires). Una sede **inactiva** deja de aparecer en los selectores.

## Los turnos de reserva siguen el horario

Con el módulo de reservas prendido, los **turnos** de cada zona salen de este horario: uno por hora en punto, desde la primera hora en punto que no es anterior a la apertura hasta el último que **termina** antes del cierre. Si abrís de 14:30 a 19:00, hay turnos de 15, 16, 17 y 18.

Cuando cambiás un horario, los turnos se regeneran solos en unos segundos. Los turnos que ya empezaron no se tocan. Si un turno con reservas queda fuera del horario nuevo, **no se borra**: queda marcado "fuera de horario", no se vende más y aparece el aviso **"Hay N reservas en franjas que quedan fuera de horario"** para que las resuelvas (reprogramarlas o cancelarlas).

<!-- ref: src/core/hours/rules.ts, src/core/hours/index.ts, src/modules/schedule/actions/schedule-actions.ts, src/modules/schedule/components/week-editor.tsx, src/modules/schedule/components/locations-manager.tsx, src/app/admin/configuracion/horarios/page.tsx, src/app/admin/configuracion/sedes/page.tsx, src/core/bookings/sync.ts -->
