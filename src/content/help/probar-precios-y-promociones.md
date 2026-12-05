# Probar precios y promociones

En **Catálogo → Probar precios** armás una **compra de prueba** y ves qué precio y qué promociones se aplican, sin vender nada. Es la forma de verificar tu oferta: un precio por día, una promo de horario, un paquete con extras.

El cálculo lo hace **el servidor**, exactamente igual que en la reserva y en la caja. Si acá da bien, al cobrar va a dar lo mismo.

## Cómo se usa

1. **Para cuándo:** el día y la hora de la visita (por defecto, mañana a las 11). Es lo que miran las reglas de precio y las promociones.
2. **Canal:** **Local** o **Web**. Un producto que no se vende por la web da el aviso "no se vende por la web".
3. Si hay más de una sede, la **sede**.
4. Si querés probar cuándo se puede comprar una promoción, abrí **Momento de la compra** y poné otra fecha (por defecto, ahora).
5. **Agregar producto:** buscalo y elegí la cantidad (en un paquete, los **invitados**), la variante si querés y, en combos y paquetes, las opciones de cada grupo (ya vienen marcadas las que van por defecto).
6. Tocá **Calcular**.

## Qué muestra

Por cada producto:

- **Precio** y de dónde sale: "Precio $ 28.000 (regla «Sábados y feriados»)", "precio base" o "precio de la variante".
- Los **recargos** de lo elegido (por unidad o por persona) y el **extra por evento**, que no recibe promociones.
- Cada **promoción** aplicada, con su etiqueta y el monto ("2x1 · 2x1 de semana: −$ 18.000").
- El **total** de la línea.

Abajo, el **total** de la compra y el **ahorro**.

## Para verificar una promo

- Cambiá la hora de la visita a un horario fuera de la promo: el descuento desaparece, aunque se compre en horario.
- Cambiá el momento de la compra a una fecha fuera de la venta: también desaparece.
- Si dos promociones valen para lo mismo, mirá cuál se aplicó: manda el orden de la lista de **Promociones**.

<!-- ref: src/core/pricing/quote.ts, src/core/pricing/promotions.ts, src/modules/catalog/pricing.ts, src/modules/catalog/actions/quote-actions.ts, src/modules/catalog/components/price-tester.tsx, src/app/admin/catalogo/probar-precios/page.tsx -->
