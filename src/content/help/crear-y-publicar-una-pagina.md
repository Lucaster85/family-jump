# Crear y publicar una página

Las páginas de la web se arman con **bloques**: una portada, un texto, una imagen… Los ordenás como quieras, los ocultás, los duplicás, y **la web no cambia hasta que publicás**.

Necesitás el permiso **Páginas de la web**, y el módulo **Web y contenidos** tiene que estar prendido (lo prende el superadmin desde **Plataforma**).

## Crear una página

1. Entrá a **Web → Páginas** y tocá **Nueva página**.
2. Escribí el **título**. La **dirección** se arma sola (por ejemplo, *Cómo llegar* queda en **/como-llegar**) y la podés cambiar. Usa solo minúsculas, números y guiones, y no puede ser una dirección que ya use el sistema (como *cuenta* o *reservar*).
3. Tocá **Crear**. Se abre el editor.

## Los bloques

Tocá **Agregar bloque** y elegí:

- **Portada:** una foto o un video grande con un título, un subtítulo y, si querés, un botón con su link. Una foto va de fondo; un video se muestra debajo del título.
- **Texto:** un título y un texto con **negrita**, listas y links.
- **Imagen:** una foto de la biblioteca, con pie de foto y un link opcional.
- **Tarjetas:** una grilla de hasta 8 tarjetas con foto, título, una línea de texto y un link. Sirve para accesos o promociones.
- **Atracciones:** una grilla de hasta 24 atracciones, cada una con foto, nombre y una línea de descripción.
- **Galería:** hasta 12 fotos de la biblioteca en una grilla.
- **Cumpleaños y eventos:** un título, un texto, una foto y un botón, para presentar cumpleaños, eventos o grupos.
- **Preguntas frecuentes:** muestra las preguntas de **una sección** de la ayuda de la web. Las preguntas se cargan **una sola vez**, en **Web → Preguntas frecuentes**, y acá solo elegís la sección.
- **Contacto y mapa:** la dirección con «Cómo llegar», el teléfono, el WhatsApp, el email, las redes y los horarios. **No se cargan acá**: salen de **Datos y marca** y de **Horarios**, así nunca quedan distintos.
- **Botón de reserva:** una invitación a reservar. Lleva a la dirección de reserva de **Datos y marca → Web pública**; **si esa dirección no está cargada, el bloque no se muestra** (nunca queda un botón que no lleva a ningún lado).
- **Formulario de consulta:** un formulario para que escriban (nombre, email o teléfono, y su consulta). Las consultas llegan a **Web → Consultas**. **Solo se muestra si está configurada la protección contra robots**; si no, en su lugar se ofrecen el teléfono y el WhatsApp del negocio. Ver el tema «Consultas de la web».

- **Precios y packs:** hasta 8 productos del **catálogo**, con su foto, su descripción corta y su precio **real**: nunca muestra un precio distinto al que se cobra, y si cambiás un precio en el catálogo, la web cambia sola. Elegí cómo se muestra el precio:
  - **«Desde $X»:** el más bajo entre el precio del producto, sus variantes y sus reglas vigentes (si son todos iguales, solo «$X»).
  - **El detalle:** una línea por regla ("Lunes a jueves: $ 22.000"), agrupadas por modalidad, y «Otros días y horarios» con el precio base solo si se cobra en algún horario de la semana.

  Abajo dice "Precios finales con IVA incluido". Un producto archivado no aparece en la web (el editor avisa "Este producto ya no se vende").
- **Promociones:** las promociones **activas** marcadas **Mostrar en la web** (en **Catálogo → Promociones**), en el orden de la lista y hasta 8, con su etiqueta ("2x1"), nombre, descripción, imagen y cuándo valen. **Aparecen y desaparecen solas** cuando empieza o termina su venta. Si no hay ninguna, el bloque no se muestra.

Con más de una sede, los dos bloques del catálogo tienen **Sede**: vacía muestra las reglas y promociones de todas las sedes.

Cada bloque tiene **límites de caracteres** para que la página se vea bien en el celular. Las fotos y los videos se eligen de la **biblioteca** (**Web → Medios**): si todavía no subiste el que necesitás, subilo primero.

En la lista de bloques podés **subir**, **bajar**, **editar**, **duplicar** o **borrar** cada uno, y apagar **Se muestra en la web** para ocultarlo sin perderlo.

## Guardar, ver cómo queda y publicar

- **Guardar borrador:** guarda lo que armaste. Se puede guardar a medio hacer, y **no cambia la web**.
- **Vista previa:** te muestra la página como se va a ver, con el mismo diseño de la web. Solo la ves vos, con tu sesión. Para ver cómo queda en el celular, abrila desde el celular.
- **Publicar:** la página pasa a verse en la web. Para publicar, cada bloque tiene que estar completo (por ejemplo, la imagen elegida o el texto escrito); si falta algo, el sistema te dice en qué bloque.
- **Historial de versiones:** cada publicación queda guardada y se puede volver a ella. Ver el tema «Volver a una versión anterior».
- **Sacar de la web:** la página deja de verse, pero no se pierde: podés volver a publicarla.

Una página **publicada con cambios sin guardar o sin publicar** se marca así en la lista: lo que ve la gente sigue siendo la última versión publicada.

## La página de inicio

En **Datos de la página** podés activar **Es la página de inicio**: pasa a ser lo que se ve en la dirección principal de la web, en lugar de la portada provisoria. Solo una página puede ser la de inicio.

<!-- ref: src/modules/web/components/block-forms.tsx, src/core/web/blocks.ts, src/core/web/pages.ts, src/core/web/page-store.ts, src/modules/web/actions/page-actions.ts, src/modules/web/components/page-editor.tsx, src/modules/web/components/pages-manager.tsx, src/modules/web/components/block-forms.tsx, src/ui/public/page-blocks.tsx, src/app/admin/web/paginas/page.tsx, src/app/admin/web/paginas/[id]/page.tsx, src/app/(public)/[slug]/page.tsx, src/app/(public)/vista-previa/[id]/page.tsx, src/modules/web/catalog-blocks.ts, src/core/catalog/web-view.ts -->
