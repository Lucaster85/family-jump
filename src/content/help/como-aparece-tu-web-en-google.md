# Cómo aparece tu web en Google

Cuando alguien busca tu negocio en Google, o comparte un link de tu web por WhatsApp o en redes, se muestran un **título**, una **descripción** y, a veces, una **imagen**. Podés elegirlos para cada página.

Necesitás el permiso **Páginas de la web**.

## Elegir cómo se ve una página

1. Abrí la página en **Web → Páginas**.
2. En **Datos de la página**, bajá hasta **Cómo se ve en Google y al compartir el link**.
3. Completá lo que quieras y tocá **Guardar datos**:
   - **Título para buscadores:** hasta 70 caracteres. Si lo dejás vacío, se usa el título de la página, con el nombre del negocio.
   - **Descripción para buscadores:** hasta 160 caracteres. Si la dejás vacía, se usa el comienzo del primer texto de la página; y si no hay, la nota del pie del negocio.
   - **Imagen para compartir:** una foto de la biblioteca. Es la que aparece al compartir el link.

Todo es opcional: sin completar nada, la web igual muestra un título y una descripción razonables.

## Lo que se arma solo

- **Mapa del sitio (`/sitemap.xml`):** lista el inicio y todas las páginas **publicadas**, para que Google las encuentre. Una página sin publicar no aparece. Se actualiza solo al publicar o sacar una página.
- **Datos del negocio:** el inicio lleva, escondidos para quien mira, el nombre, la dirección, el teléfono, el email, las redes y los horarios del negocio, en el formato que entienden los buscadores. Salen de **Datos y marca** y de **Horarios**: si los actualizás ahí, se actualizan solos.
- **Qué se indexa:** solo la web **en producción**. El sistema interno, las cuentas y la vista previa **nunca** se ofrecen a los buscadores, y en un ambiente de pruebas no se indexa nada.

## Cuánto tarda en verse un cambio

Lo que publicás, editás o apagás **se ve enseguida** en la web. Por dentro, la web guarda unos segundos lo que lee de la base para ir más rápido, y lo vacía apenas hacés un cambio. Si el negocio corre en más de un servidor, otro servidor puede mostrar lo anterior hasta **30 segundos**.

Google y las redes tardan **más** en enterarse: pueden pasar días hasta que el buscador muestre el título nuevo, y WhatsApp o las redes guardan por un tiempo la imagen vieja de un link ya compartido.

<!-- ref: src/core/web/seo.ts, src/core/web/content-cache.ts, src/modules/web/seo.ts, src/modules/web/actions/page-actions.ts, src/modules/web/components/page-editor.tsx, src/app/sitemap.ts, src/app/robots.ts, src/app/(public)/[slug]/page.tsx -->
