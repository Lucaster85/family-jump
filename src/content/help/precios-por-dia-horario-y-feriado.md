# Precios por día, horario y feriado

Un producto tiene su **precio base**. Si querés cobrar distinto según el día, el horario, los feriados, unas fechas o la modalidad (por ejemplo, sala abierta o cerrada), cargá **reglas de precio** en la pestaña **Precios** del producto.

## Cómo se elige el precio

**Se usa la primera regla de la lista que coincide.** Si ninguna coincide, vale el precio de la modalidad (si tiene uno propio) o el precio base. Lo que cuenta es el día y la hora **del uso** (el turno o el evento), no cuándo se compra.

Por ejemplo, un cumpleaños con base $20.000 y estas reglas, en este orden:

1. **Sábados y feriados · Sala cerrada**: $32.000.
2. **Sábados y feriados** (todas las modalidades): $28.000.
3. **Viernes**: $25.000.
4. **Lunes a jueves, no feriados**: $22.000.

Un sábado con sala cerrada vale $32.000 (regla 1); con sala abierta, $28.000 (regla 2). Un lunes feriado vale $28.000: la regla 4 no aplica en feriados. Un domingo no tiene regla: vale el precio base.

El orden importa cuando dos reglas valen para el mismo momento: si la regla 2 (todas las modalidades) estuviera arriba de la 1, la sala cerrada también costaría $28.000. Ordenalas con las flechas.

## Cargar una regla

1. En la pestaña **Precios**, tocá **Nueva regla**.
2. Poné un **nombre**: lo ve el cliente en la web ("Lunes a jueves").
3. Si el producto tiene modalidades o variantes, elegí una o dejá **Todas**.
4. Elegí los **días** (o usá **Lunes a viernes**, **Fin de semana** o **Todos**).
5. Elegí qué pasa con los **feriados**:
   - **Como el día que cae:** un feriado lunes cuenta como lunes.
   - **También todos los feriados:** la regla vale además cualquier feriado ("Sábados y feriados"). Sin días elegidos, vale **solo** los feriados.
   - **Nunca en feriados:** la regla no vale un feriado ("Lunes a jueves, no feriados").
6. El **horario**: **Todo el día**, o desde y hasta. La hora de fin no está incluida: "de 10 a 15" vale hasta las 14:59.
7. Si querés, en **Solo entre estas fechas**, una fecha desde y una hasta (las dos incluidas).
8. El **precio**, con IVA incluido, y **Guardar**.

Si hay más de una sede, también elegís la **sede** (o **Todas las sedes**).

Los feriados salen del registro de **Feriados** de la configuración.

## Programar un aumento

**Para programar un aumento, cargá una regla con fecha desde** (por ejemplo, desde el 1 de enero) con el precio nuevo y **ponela primera**. Desde ese día tapa a las demás; antes, no cambia nada.

## El mapa de la semana

Arriba de las reglas, el **mapa** muestra una barra por día con el precio de cada horario, en colores: más oscuro, más caro. Tocá un tramo para ver de dónde sale ("Regla «Viernes»" o "Precio base"). Elegí otra **semana**, otra **modalidad** o, con más de una sede, otra **sede**. Los feriados de esa semana aparecen marcados. Así ves enseguida si una regla tapa a otra o si quedó algún día con el precio base.

## Historial

Cada regla que se carga, se cambia o se archiva queda en la pestaña **Historial** del producto, con su resumen, el precio y quién lo hizo.

<!-- ref: src/core/pricing/window.ts, src/core/pricing/price.ts, src/core/pricing/week-map.ts, src/core/catalog/price-rules.ts, src/core/catalog/price-rule-service.ts, src/modules/catalog/actions/price-rule-actions.ts, src/modules/catalog/components/price-rules.tsx, src/ui/price-week-map.tsx, src/ui/weekday-picker.tsx, src/ui/time-range-field.tsx -->
