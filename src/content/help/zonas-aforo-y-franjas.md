# Zonas, aforo y franjas

Las **zonas** son las áreas del local que tienen su propio límite de gente: por ejemplo, **Área principal** (60 personas a la vez) y **Kids Zone** (20). Cada salto ocupa lugar en **una sola zona**. Las cargás en **Reservas → Zonas y aforo**.

## Cargar una zona

1. Tocá **Nueva zona**.
2. Poné el **nombre** ("Área principal").
3. La **capacidad**: cuántas personas pueden saltar **a la vez**.
4. El **recambio**: los minutos entre un turno y el siguiente para que salga un grupo y entre otro. Con 10 minutos, el turno de las 15:00 es **de 15:00 a 15:50**.
5. El **color** con que se ve en el tablero.
6. Tocá **Guardar**.

Ordená las zonas con las flechas: así aparecen en el tablero. Las **edades** no van en la zona sino en cada salto (pestaña **Salto** del producto): "Kids Zone de 2 a 6 años" se carga en los saltos de esa zona.

Una zona no se puede **archivar** mientras la use algún salto: primero pasá esos saltos a otra zona.

## Reglas de aforo

A veces la capacidad cambia: en vacaciones entra más gente, o los sábados a la tarde preferís dejar menos lugares y más recambio. Para eso, tocá la zona y cargá **reglas de aforo**, como las reglas de precio.

**Se usa la primera regla de la lista que coincide** con el día y la hora del turno. Si ninguna coincide, valen la capacidad y el recambio de la zona.

Por ejemplo, "Área principal" con 60 lugares y 10 minutos de recambio, y estas reglas en este orden:

1. **Vacaciones de invierno**, del 13/07 al 24/07: 100 lugares.
2. **Sábados de 15 a 19**: 80 lugares y recambio de 15 minutos.

Un sábado común, los turnos de 15, 16, 17 y 18 tienen 80 lugares (y terminan a los 45 minutos); el resto, 60. Un sábado de vacaciones, todos los turnos tienen 100: la regla 1 está arriba y gana. Si las invertís, el sábado de vacaciones a la tarde tendría 80.

Para cargar una regla:

1. Tocá la zona y después **Nueva regla**.
2. Poné el **nombre**, los **días**, qué pasa con los **feriados** y el **horario** (vale para los turnos que **empiezan** desde la hora de inicio y antes de la de fin).
3. Si querés, en **Solo entre estas fechas**, desde y hasta.
4. La **capacidad**, el **recambio** o los dos (lo que dejes vacío sale de la zona).
5. Tocá **Guardar**. Hasta 20 reglas por zona.

## Cómo salen los turnos (franjas)

Los **turnos** de cada zona se arman solos con el **horario de apertura** y los **días especiales** de la sede: uno por hora en punto, desde la primera hora en punto que no es anterior a la apertura hasta el último que termina antes del cierre. Por ejemplo:

- Abierto de 10 a 20: turnos de 10, 11, … hasta 19 (el de 19 termina a las 20).
- Un feriado con horario especial de 14:30 a 19: turnos de 15, 16, 17 y 18.
- Un viernes de 10 a 13 y de 16 a 21:30: turnos de 10, 11, 12, 16, 17, 18, 19 y 20 (el de 21 terminaría a las 22).

Se arman para los próximos **90 días** (se cambia en **Configuración → Datos y marca → Reservas**) y se completan solos todos los días. Cuando cambiás una zona, una regla de aforo, un horario o un feriado, se regeneran en unos segundos. Lo que ya empezó no se toca nunca, y un turno con reservas nunca se borra: si queda fuera de horario, se marca y no se vende más. Si una regla baja la capacidad por debajo de lo ya reservado, ese turno conserva su capacidad.

En la zona, **Ver los turnos de una semana** muestra cada turno con sus lugares.

## Configurar un salto

Cada producto de tipo **Salto** necesita su configuración para poder reservarse. En el producto, pestaña **Salto**:

- **Zona:** dónde ocupa lugar.
- **Horas:** un salto de **2 horas** ocupa dos turnos seguidos.
- **Personas por unidad:** cuántos lugares ocupa cada unidad vendida (por ejemplo, 5 para un Family Pack).
- **Llegar minutos antes:** se avisa en la web y en la confirmación.
- **Solo para algunas edades** (opcional).
- **Pide el consentimiento** (con el módulo de consentimientos prendido).

Mientras falte, el producto muestra **Falta configurar el salto** en la lista y no se puede reservar. Un **combo** puede incluir **un solo salto**: ocupa lugar según ese salto.

<!-- ref: src/core/bookings/zones.ts, src/core/bookings/slots.ts, src/core/bookings/jump.ts, src/core/bookings/zone-service.ts, src/core/db/schema/bookings.ts, src/modules/bookings/actions/zone-actions.ts, src/modules/bookings/actions/jump-actions.ts, src/modules/bookings/components/zones-manager.tsx, src/modules/bookings/components/jump-config.tsx, src/app/admin/reservas/zonas/page.tsx, src/core/bookings/sync.ts, src/modules/bookings/components/slots-preview.tsx -->
