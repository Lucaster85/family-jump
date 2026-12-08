# Feriados y días especiales

Esta pantalla junta, **en una sola lista por fecha**, los feriados y los días con un horario distinto del habitual (cerrado o con horario especial). Para cada fecha dice qué día es y si el local abre, cierra o tiene horario especial.

Necesitás el permiso **Configuración del negocio**.

## Cómo funciona

- **Un feriado no cambia el horario por sí solo.** Un feriado que cae un día que el local abre, abre con su horario habitual. Un feriado que cae un día **cerrado** (por ejemplo, un lunes) queda cerrado, como cualquier lunes.
- Para que un feriado tenga un **horario propio**, se le define "ese día: horario especial".
- Un día especial **manda** sobre el horario de la semana.

**Ejemplo:** los lunes el local está cerrado. El lunes 12 de octubre es feriado y querés abrir de 14:00 a 20:00. Cargás el feriado y, en "Ese día", elegís **Horario especial** de 14:00 a 20:00. Ese lunes el local abre de 14 a 20 y además cuenta como feriado. Si no le cargás horario especial, ese lunes sigue cerrado.

## Agregar un feriado

1. Entrá a **Más → Configuración → Feriados y días especiales**.
2. Tocá **Agregar feriado**, cargá la **fecha** y el **nombre**.
3. En **Ese día**, elegí: **Horario habitual**, **Cerrado** u **Horario especial** (con su hora de apertura y de cierre).
4. Tocá **Guardar**.

Para cambiar o borrar un feriado, tocalo en la lista. Solo puede haber **un feriado por fecha**.

## Agregar un día especial (sin ser feriado)

Tocá **Agregar día especial**, elegí la fecha y si ese día el local **cierra** o abre con **horario especial** (una fiesta privada, una obra, un horario reducido). Para volver al horario habitual, abrí ese día y elegí **Horario habitual**.

## Cargar muchos feriados juntos

Tocá **Importar feriados** y subí una planilla con dos columnas: **Fecha** y **Nombre**. Si una fecha ya existe, se actualiza su nombre. Los feriados se mueven o aparecen nuevos durante el año: siempre los podés corregir acá.

## Feriados, días especiales y turnos de reserva

Con el módulo de reservas prendido, un **día cerrado** no tiene turnos y un **horario especial** tiene los turnos de ese horario. Los feriados también cambian el aforo si una regla de aforo dice "También todos los feriados" o "Nunca en feriados" (ver **Zonas, aforo y franjas**). Los turnos se regeneran solos al guardar. Si el día ya tenía reservas, aparece el aviso **"Hay N reservas en franjas que quedan fuera de horario"**: esas reservas siguen en pie hasta que las resuelvas. Debajo queda el enlace para verlas y pasarlas a otro día o cancelarlas (ver **Cerrar un día con reservas**).

<!-- ref: src/core/hours/rules.ts, src/modules/schedule/actions/schedule-actions.ts, src/modules/schedule/holidays-importer.ts, src/modules/schedule/components/calendar-manager.tsx, src/app/admin/configuracion/feriados-y-dias-especiales/page.tsx, src/core/bookings/sync.ts -->
