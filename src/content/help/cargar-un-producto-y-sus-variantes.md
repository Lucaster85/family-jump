# Cargar un producto y sus variantes

Todo lo que se vende es un **producto**: unas medias, una gaseosa, una hora de salto o un cumpleaños. Se cargan en **Catálogo → Productos**. Antes conviene tener armadas las categorías (ver "Unidades de negocio y categorías").

## Cargar un producto

1. Tocá **Nuevo producto**.
2. Elegí el **tipo**:
   - **Producto:** medias, gaseosas, cualquier cosa que se vende tal cual.
   - **Combo:** varias cosas juntas a un precio.
   - **Salto:** una entrada por tiempo (solo si el módulo de reservas está prendido).
   - **Paquete de evento:** un cumpleaños o un evento por persona (solo si el módulo de eventos está prendido).

   El tipo **no se cambia después**: si te equivocaste, archivá el producto y cargalo de nuevo.
3. Completá el **nombre** y la **categoría**. La **unidad de negocio** se completa sola con la de la categoría; la podés cambiar.
4. Escribí el **precio con IVA incluido**: es el precio final que paga el cliente.
5. Marcá dónde se vende: **Se vende en la web** y **Se vende en el local**.
6. Si querés, abrí **IVA y código interno** (el IVA es 21 % salvo que tu contador diga 10,5 %) y **Descripción e imagen** (una línea corta para las tarjetas de la web, una descripción con lo que incluye y una foto de la biblioteca de medios).
7. Si tiene **variantes**, sumalas con **Agregar variante** (ver abajo).
8. Tocá **Guardar**. Todo se guarda junto: si algo falla, no queda nada a medias.

Por ejemplo: **Medias**, tipo Producto, categoría "Tienda › Medias", unidad Tienda, $3.500, en la web y en el local, con las variantes **S**, **M** y **L**.

## Variantes (o modalidades)

Las **variantes** son las versiones de un mismo producto: los **talles** de las medias o los **sabores** de una gaseosa. En un paquete de evento se llaman **modalidades** (por ejemplo, sala abierta y sala cerrada). Un combo no tiene variantes: se arma con sus grupos.

- Cada variante tiene **nombre** y, si cuesta distinto, su **precio**. **Vacío = mismo precio que el producto.**
- Hasta 20 por producto, sin nombres repetidos.
- En la pestaña **Variantes** del producto podés agregarlas, editarlas, ordenarlas con las flechas y archivarlas.
- **Se vende** apaga una variante sin borrarla: por ejemplo, un talle que se agotó. Cuando vuelve a haber, la prendés.

## Saltos: la pestaña Salto

Un producto de tipo **Salto** (con el módulo de reservas prendido) tiene la pestaña **Salto**: la **zona** donde ocupa lugar, cuántas **horas** dura, cuántas **personas por unidad** ocupa, los minutos para **llegar antes**, las **edades** (si tiene) y si **pide el consentimiento**. Sin esa configuración no se puede reservar, y la lista muestra **Falta configurar el salto**. El detalle está en el tema **Zonas, aforo y franjas**.

## Historial de precios

Cada vez que cambia el **precio** del producto o el de una variante, queda una línea en la pestaña **Historial**: qué cambió, el precio nuevo, cuándo y quién. Si guardás sin cambiar el precio, no se agrega nada. El historial no se borra. Lo que ya se vendió guarda su propio precio: cambiar el precio no cambia ventas viejas.

## Archivar y restaurar

**Archivar** (en la pestaña **Datos**) saca el producto de la venta y de la web; lo que ya se vendió no cambia. Para verlo de nuevo, en la lista usá el filtro **Archivados**, abrilo y tocá **Restaurar**. No se puede restaurar si su categoría o su unidad de negocio están archivadas: primero cambiáselas o restauralas.

## La lista

La lista muestra los productos agrupados por categoría, con su precio ("Desde" si alguna variante cuesta menos), su tipo y dónde se vende. Buscá por nombre o por código, o filtrá por categoría, tipo o archivados. Sin buscar ni filtrar, cada producto tiene sus flechas para ordenarlo dentro de su categoría.

<!-- ref: src/core/catalog/products.ts, src/core/catalog/product-service.ts, src/core/db/schema/catalog.ts, src/modules/catalog/actions/product-actions.ts, src/modules/catalog/components/product-fields.tsx, src/modules/catalog/components/new-product.tsx, src/modules/catalog/components/product-detail.tsx, src/modules/catalog/components/product-list.tsx, src/app/admin/catalogo/page.tsx, src/app/admin/catalogo/nuevo/page.tsx, src/app/admin/catalogo/[id]/page.tsx, src/modules/bookings/components/jump-config.tsx -->
