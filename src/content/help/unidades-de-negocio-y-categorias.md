# Unidades de negocio y categorías

Antes de cargar productos conviene armar **cómo se agrupan**. Se hace en **Catálogo → Categorías**, que tiene dos pestañas: **Categorías** y **Unidades de negocio**.

## Unidades de negocio

Son los **rubros** del local: sirven para ver las ventas por rubro y para el comprobante. El sistema trae cuatro: **Salto**, **Tienda**, **Eventos** y **Gastronomía**. Podés renombrarlas, ordenarlas, sumar otras o archivar las que no uses.

1. En la pestaña **Unidades de negocio**, tocá **Nueva unidad**.
2. Escribí el **nombre** (hasta 60 letras) y tocá **Guardar**.

- No puede haber dos unidades con el mismo nombre: "Gastronomía" y "gastronomia" cuentan como el mismo.
- **Archivar** saca la unidad de la lista. No se puede archivar una unidad que usa un producto o una categoría (por ejemplo: "La usan 3 productos. Pasalos a otra unidad antes de archivarla"), y siempre tiene que quedar al menos una.

## Categorías y subcategorías

Las categorías tienen **dos niveles**: una categoría (por ejemplo, **Salto**) y, adentro, sus subcategorías (**Entradas**, **Pases**). Una subcategoría no tiene subcategorías.

1. En la pestaña **Categorías**, tocá **Nueva categoría**.
2. Escribí el **nombre** y, si querés, elegí su **unidad de negocio**: es la que se propone al cargar un producto de esa categoría.
3. Tocá **Guardar**.
4. Para sumar una subcategoría, tocá **Agregar subcategoría** en la tarjeta de la categoría. Ya viene con la unidad de la categoría; la podés cambiar.

Por ejemplo, "Salto → Entradas" con la unidad **Salto** y "Tienda → Medias" con la unidad **Tienda**.

- **Editar** abre la categoría: podés cambiarle el nombre, la unidad o pasarla adentro de otra categoría (**Adentro de**). Una categoría que ya tiene subcategorías no puede ir adentro de otra.
- Dos categorías del mismo nivel no pueden llamarse igual (sin importar mayúsculas ni acentos). Dos subcategorías de categorías distintas sí: "Salto → Promos" y "Tienda → Promos".
- **Archivar** está adentro de **Editar**. Una categoría con subcategorías o con productos no se archiva: primero archivá o mové sus subcategorías y sus productos.

## Ordenar

Cada tarjeta tiene las flechas **subir** y **bajar**. El orden se guarda en el momento. Las subcategorías se ordenan dentro de su categoría.

<!-- ref: src/core/catalog/categories.ts, src/core/catalog/service.ts, src/core/db/schema/catalog.ts, src/modules/catalog/actions/category-actions.ts, src/modules/catalog/components/categories-manager.tsx, src/app/admin/catalogo/categorias/page.tsx, src/ui/reorder-buttons.tsx -->
