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

<!-- ref: src/core/hours/rules.ts, src/core/hours/index.ts, src/modules/schedule/actions/schedule-actions.ts, src/modules/schedule/components/week-editor.tsx, src/modules/schedule/components/locations-manager.tsx, src/app/admin/configuracion/horarios/page.tsx, src/app/admin/configuracion/sedes/page.tsx -->
