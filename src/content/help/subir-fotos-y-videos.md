# Subir fotos y videos

La **biblioteca** guarda las fotos y los videos de la web. Primero se suben acá y después se elige dónde usarlos (en una página o en un banner). Así una foto se carga una sola vez.

Necesitás el permiso **Biblioteca de medios**, y el módulo **Web y contenidos** tiene que estar prendido (lo prende el superadmin desde **Plataforma**).

## Subir una foto

1. Entrá a **Web → Medios** y tocá **Subir foto**.
2. Elegí la foto. Se abre el **recorte**: elegí una proporción (cuadrada, horizontal, panorámica o vertical), mové y acercá la foto para quedarte con la parte que querés, o dejala en **Original** para subirla sin recortar.
3. Tocá **Subir**.

Se aceptan fotos **JPG, PNG o WebP de hasta 10 MB**. El sistema las prepara en varios tamaños para que la web cargue rápido en el celular y les saca los datos ocultos (como el lugar donde se sacó la foto). No se aceptan otros archivos.

## Agregar un video

Los videos **no se suben**: se enlazan desde **YouTube** o **Vimeo**.

1. Tocá **Agregar video**.
2. Pegá la dirección del video, que empieza con **https://**.
3. Tocá **Agregar**.

Si la dirección no es de YouTube o de Vimeo, no se acepta.

## Descripción y etiquetas

Tocá una foto o un video para editarlos:

- **Descripción (texto alternativo):** qué se ve. La leen los buscadores y las personas que usan lector de pantalla, así que conviene completarla.
- **Etiquetas:** palabras separadas por coma (por ejemplo, *cumples, verano*) para encontrarla después con el buscador o con los botones de etiquetas.

## Borrar

Tocá el medio y luego **Borrar**. **Si se usa en una página o un banner, no se borra**: el sistema te dice dónde está en uso, y primero hay que sacarlo de ahí.

<!-- ref: src/core/web/media.ts, src/core/web/media-usage.ts, src/core/storage/images.ts, src/modules/web/media.ts, src/modules/web/actions/media-actions.ts, src/modules/web/components/media-library.tsx, src/app/admin/web/medios/page.tsx -->
