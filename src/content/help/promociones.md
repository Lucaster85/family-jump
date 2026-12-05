# Promociones

Las promociones se aplican **solas** cuando valen: el sistema calcula el descuento al cobrar, en la web y en el local. No hace falta ningún código. Se cargan en **Catálogo → Promociones**.

## Los tipos

- **Lleva N, paga M** (2x1, 3x2, "10 pagan 8"): se juntan las unidades de los productos de la promoción, se ordenan de mayor a menor precio, se arman grupos y en cada grupo **las más baratas van de regalo**. Con un 2x1 en "1 hora" y "2 horas", una de 2 horas y una de 1 hora forman un grupo y la de 1 hora sale gratis.
- **Porcentaje:** un porcentaje menos en cada unidad ("20 % menos").
- **Monto de descuento:** un monto menos en cada unidad ("$ 2.000 menos").
- **Precio especial:** cada unidad a un precio fijo ("A $ 9.900").

En porcentaje, monto y precio especial podés pedir una **cantidad mínima** (por ejemplo, 10 % llevando 10 o más).

## Cargar una promoción

1. Tocá **Nueva promoción** y poné el **nombre** (se ve en la web y en el detalle de la compra).
2. **Qué descuento:** elegí el tipo y sus valores. Abajo ves cómo se va a ver la etiqueta ("2x1").
3. **En qué productos:** buscalos uno por uno. Valen para todas sus variantes. En una promoción guardada también podés **Agregar todos los de una categoría**: suma los que hay **en ese momento** (uno que cargues después no entra solo).
4. **Cuándo vale:** los días, los feriados, el horario y, si querés, las fechas de las visitas. **Se mira el día y la hora en que se usa, no cuándo se compra:** quien compra el martes a la noche para el miércoles a las 11 tiene el 2x1 "de 10 a 15"; quien compra a las 10 para las 17, no.
5. **Cuándo se puede comprar** (opcional): desde y hasta, en hora del negocio.
6. **Canales:** si vale en la web, en el local o en los dos. Con más de una sede, elegís la **sede** o **Todas las sedes**.
7. **Se puede sumar con otras:** ver abajo.
8. **En la web** (opcional): mostrarla en el bloque de promociones de las páginas, con una descripción y una imagen.
9. Tocá **Guardar y activar**, o **Guardar en pausa** si todavía no la querés usar. Para activarla hace falta al menos un producto y un canal.

## Estado

Cada promoción muestra su estado: **Activa**, **Programada** (todavía no empezó la venta o, si no tiene, la primera fecha de visita), **Pausada** o **Vencida** (pasó el fin de la venta o la última fecha de visita). La lista muestra por defecto las activas y las programadas; con **Estado** ves las demás. **Pausar** la deja sin efecto hasta que la actives. Las **vencidas** se pueden **archivar**.

## Orden y combinación

**Si dos promociones valen para lo mismo, se aplica la de más arriba.** Ordenalas con las flechas. Una promoción que **no** se suma con otras solo toma unidades que ninguna otra tomó. Las que **se suman** se aplican además, sobre lo que quedó.

Por ejemplo, un 3x2 arriba y un 10 % los martes abajo, las dos que se suman: 3 entradas de $10.000 un martes. El 3x2 deja una gratis; el 10 % se calcula sobre las otras dos: $1.000 + $1.000. Si alguna de las dos no se suma, el 10 % no aplica.

Cada cambio de una promoción queda registrado en la **Auditoría**: cambia lo que se cobra.

<!-- ref: src/core/catalog/promotions.ts, src/core/catalog/promotion-service.ts, src/modules/catalog/actions/promotion-actions.ts, src/modules/catalog/components/promotion-form.tsx, src/modules/catalog/components/promotion-list.tsx, src/app/admin/catalogo/promociones/page.tsx, src/app/admin/catalogo/promociones/nueva/page.tsx, src/app/admin/catalogo/promociones/[id]/page.tsx -->
