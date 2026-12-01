# Editar el menú de la web

La web tiene dos menús: el de la **cabecera** (arriba, en todas las páginas) y el del **pie** (abajo). Desde acá armás las entradas de cada uno.

Necesitás el permiso **Páginas de la web**, y el módulo **Web y contenidos** tiene que estar prendido (lo prende el superadmin desde **Plataforma**).

## El menú automático

Mientras no cargues ninguna entrada, la web usa su **menú automático**: Inicio, Preguntas frecuentes (si están prendidas) y Contacto. Para cambiarlo, tocá **Empezar con el menú automático**: esas entradas se cargan para que las puedas editar, ordenar o borrar. También podés empezar de cero con **Agregar entrada**.

Cuando cargás entradas propias en un menú, **manda lo que cargaste**: el automático deja de usarse en ese menú. **Volver al menú automático** borra todas tus entradas de ese menú.

## Agregar una entrada

1. Entrá a **Web → Menú** y tocá **Agregar entrada** en la cabecera o en el pie.
2. Escribí el **texto** que se va a leer (hasta 40 caracteres).
3. Elegí a dónde lleva:
   - **Una página de la web:** una de las que armaste en **Web → Páginas**.
   - **Una dirección:** una página del sitio (como **/cumples**) o una que empiece con **https://**.
4. Tocá **Guardar**.

Cada menú puede tener hasta **8 entradas**.

## Ordenar y ocultar

Con las flechas **Subir** y **Bajar** cambiás el orden. El interruptor **Se muestra en la web** oculta una entrada sin perderla.

## Páginas que no están publicadas

Si una entrada lleva a una página que **no está publicada**, **no se muestra** en la web (así nunca hay un enlace que lleve a un error) y aparece marcada acá. Cuando publiques la página, la entrada aparece sola. Si borrás una página, sus entradas del menú se borran con ella.

<!-- ref: src/core/web/navigation.ts, src/core/web/navigation-store.ts, src/modules/web/actions/navigation-actions.ts, src/modules/web/components/navigation-manager.tsx, src/modules/web/public-site.ts, src/app/admin/web/menu/page.tsx -->
