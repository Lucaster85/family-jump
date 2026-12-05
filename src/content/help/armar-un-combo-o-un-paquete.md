# Armar un combo o un paquete

Un **combo** son varias cosas juntas a un precio (por ejemplo, "Salto + medias"). Un **paquete de evento** es un cumpleaños o un evento por persona (por ejemplo, "Cumple Jump" con comida, animador y extras). Los dos se arman en la pestaña **Contenido** del producto, con **grupos** y **opciones**.

## Cómo se piensa

- Un **grupo** es una parte del combo o del paquete: "Principal", "Bebida", "Extras". Dice **cuántas** opciones se eligen: como mínimo y como máximo.
- Cada **opción** es un producto del catálogo, con su **cantidad** y, si cuesta más, su **recargo**.
- Un grupo con **una sola opción** y "elegir 1" se muestra como **Incluido**: viene siempre.

Arriba de la pestaña, una frase resume el contenido: por ejemplo, "Elegí 1 principal entre 3 · Incluye 1 Animador por evento · Hasta 2 extras".

## Agregar algo incluido

1. Tocá **Agregar algo incluido**.
2. Elegí el **producto** (por ejemplo, "Salto 1 hora" o "Medias") y la **cantidad**.
3. Si el producto tiene variantes, podés fijar una o dejarla vacía: se elige **al vender o al entregar** (como el talle de las medias).
4. Tocá **Guardar**.

## Agregar un grupo para elegir

1. Tocá **Agregar grupo**.
2. Escribí el **nombre** ("Bebida") y cuántas se eligen: **como mínimo** y **como máximo**. Con mínimo 0, el grupo es opcional ("Hasta 2 extras").
3. Cargá la **primera opción**. Un grupo siempre tiene al menos una.
4. Tocá **Guardar** y, en la tarjeta del grupo, sumá las demás con **Agregar opción**.

Marcá **Por defecto** la opción que se propone al vender (tantas como el mínimo; si faltan, la tarjeta avisa).

## Por persona o por evento (paquetes)

En un paquete cada opción cuenta **por persona** (una pizza por invitado) o **por evento** (un animador por festejo). El **recargo** se cuenta igual:

- **Por persona:** se suma al precio por persona. Elegir hamburguesa (+$1.500) en un cumple de 15 invitados suma $1.500 a cada uno.
- **Por evento:** se suma una sola vez. Una extensión de 30 minutos (+$40.000) suma $40.000 al festejo.

En un combo, todo va **por combo**: si se venden 2 combos, van 2 de cada cosa.

## Qué puede ir adentro

- En un **combo**: productos y saltos. Un combo no lleva otro combo ni un paquete.
- En un **paquete**: productos, saltos y combos. Un paquete no lleva otro paquete.
- Nunca el mismo producto ni uno archivado.

## Reglas que cuida el sistema

- Hasta 12 grupos por producto y 20 opciones por grupo.
- El mínimo no puede ser mayor que el máximo, ni el máximo mayor que la cantidad de opciones del grupo.
- La última opción de un grupo no se quita: si no va más, **archivá el grupo**.
- Si archivás un producto que es opción de un combo, el combo muestra **Una opción ya no se vende** hasta que la quites.

Lo que se elige y los recargos los calcula siempre el servidor al vender.

<!-- ref: src/core/catalog/bundles.ts, src/core/catalog/bundle-service.ts, src/core/pricing/bundles.ts, src/modules/catalog/actions/bundle-actions.ts, src/modules/catalog/components/bundle-content.tsx, src/app/admin/catalogo/[id]/page.tsx -->
