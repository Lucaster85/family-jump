# Etapa 3: revisión de seguridad (cierre, CA8)

> Hecha el 2026-12-05 sobre todo el código nuevo de la etapa 3 (unidades de negocio, categorías, productos, variantes, combos y paquetes, reglas de precio, promociones, el motor de cálculo, "Probar precios" y los bloques de la web), con el foco del plan (`etapa-3-catalogo-precios-y-promociones.md`, CA8) y de `14`, secciones 3, 5 y 7. Se leyó el código y se probaron los puntos dudosos con pruebas automáticas. Como en la etapa 2, el comando `/security-review` no se corrió (el repositorio no tiene `origin`); se hizo a mano.

## Hallazgos corregidos (cada uno deja su prueba)

| # | Hallazgo | Riesgo | Corrección y prueba |
|---|---|---|---|
| S1 | Las pantallas nuevas del catálogo dependían de que cada una recordara exigir su permiso | Una pantalla nueva sin control (las acciones igual validan, pero la pantalla mostraría datos internos) | Prueba estructural: toda pantalla de `src/app/admin/catalogo` llama a `requirePermission` con `catalog.manage` o `promotions.manage`. `tests/structure/security.test.ts` |
| S2 | `quotePreview` aceptaba cualquier cantidad de grupos en las elecciones de una línea | Un pedido armado a mano, grande, llegaba hasta el cálculo (el límite de 60 pedidos por minuto lo acotaba, pero no el tamaño) | Las elecciones de una línea tienen hasta 12 grupos (el máximo de un producto) y 20 opciones por grupo; lo frena la validación de la entrada. `tests/integration/catalog-quote.test.ts` ("rechaza un pedido con más grupos…"), que con el código anterior llegaba al cálculo |

## Revisado y sin hallazgos

- **Precios y descuentos en el servidor.** Todo precio y todo descuento que se muestra o se cobra sale de `quoteCart` (`src/modules/catalog/pricing.ts`), que lee de la base y llama a `quote`. Una prueba estructural (`tests/structure/pricing.test.ts`) falla si algo fuera de `src/core/pricing` y de `quoteCart` usa `applyPromotions` o `resolveUnitPrice`. El navegador solo dibuja lo que devuelve el servidor: "Probar precios" manda la compra y recibe el resultado; los bloques de la web reciben textos ya armados en el servidor.
- **Autorización.** Toda acción nueva es `defineAction` (prueba estructural) con `catalog.manage` o `promotions.manage`, los dos sin PIN y solo admin por defecto (`15`, sección 7). Probado acción por acción que sin el permiso no se ejecuta nada (`catalog-*.test.ts`). Con `promotions.manage` y sin `catalog.manage` se carga una promoción y no se toca el catálogo (probado).
- **Tipos atados a un módulo.** Con `bookings` o `events` apagado, sus productos no se listan, no se crean, no se editan, no se archivan, no son opción de un combo y no salen en el lookup: lo valida el núcleo con el alcance de la sesión, no la pantalla (probado).
- **Pertenencia.** Cada variante, grupo, opción y regla se busca **dentro del producto indicado**; un identificador de otro producto responde como si no existiera (probado). Las listas que se reordenan tienen que traer exactamente los mismos elementos (si cambiaron, no se guarda a medias).
- **Lookup `products`.** Exige sesión del personal; devuelve solo identificador, nombre y el tipo como código, nunca precios (probado contra el JSON de la respuesta); sin archivados y respetando los módulos.
- **Bloques públicos.** Lo que llega a `PageBlocks` tiene solo nombre, descripción corta, imagen, precios ya escritos, nombres de reglas y de modalidades, etiqueta y resumen de la promoción. Probado sobre el objeto que arma el servidor: sin código interno, IVA, canales, orden ni identificadores (`catalog-web.test.ts`, `web-view.test.ts`). Un producto archivado no aparece; una promoción solo aparece activa y marcada "Mostrar en la web".
- **Montos.** Precio, monto y recargo: de 0 (o 0,01 donde corresponde) a 99.999.999,99, con dos decimales como máximo y sin negativos; porcentaje de 0,01 a 100; cantidad de 0,001 a 9.999. Todo con `decimal.js`, nunca `number`; redondeo a dos decimales por unidad. Ningún total queda negativo (probado: monto mayor que el precio, precio fijo mayor que el precio).
- **Zod 4.** Dos errores encontrados por las pruebas durante la ejecución, corregidos en su paso: un valor por defecto vacío no pasa por la transformación (un código interno vacío habría chocado con el índice único, CA2) y un `refine` corre aunque el formato ya haya fallado (una cantidad o una hora mal escrita rompía con un error interno en vez de un mensaje, CA3 y CA4). Quedaron cubiertos con pruebas de validación.
- **Texto enriquecido.** La descripción del producto usa el esquema de la etapa 1 (sin links peligrosos; el HTML no se dibuja). Los nombres de reglas y promociones y sus descripciones se dibujan como texto plano.
- **Límites.** Hasta 1.000 unidades por cálculo y 500 por línea, 50 líneas en "Probar precios" (con 60 pedidos por minuto), 30 reglas por producto, 20 variantes, 12 grupos y 20 opciones por grupo, 100 productos por promoción, 8 productos y 8 promociones por bloque.
- **Auditoría de promociones.** Alta, cambio, pausa, activación, archivo, orden y cambios de productos quedan en `audit_log` con el antes y el después, en la misma transacción (probado).
- **Historial de precios.** `product_price_history` está en `NO_DELETE_TABLES`: el usuario de la app la modifica pero no la borra. Cada fila va en la misma transacción que el cambio (cortada a propósito, no queda nada).
- **Medios.** Una foto que usa un producto o una promoción (también archivados) no se borra de la biblioteca (probado); la imagen solo se elige de la biblioteca y tiene que ser una foto.
- **Caché.** Toda acción que cambia lo que se muestra vacía la caché de contenido (probado por acción). El estado de una promoción se calcula al dibujar.

## Riesgos aceptados o pendientes

1. **El usuario de base de la app no ve las tablas nuevas** (viene de la etapa 0; la etapa 3 suma `business_units`, `product_categories`, `products`, `product_variants`, `product_price_history`, `bundle_groups`, `bundle_group_options`, `price_rules`, `promotions` y `promotion_products`). Después del despliegue hay que repetir el paso del usuario de la app (`npm run instance:setup` con `--app-user`), como en la etapa 2. La salida de fondo sigue a decidir.
2. **El buscador del lookup toma `%` y `_` como comodines** (igual que los demás lookups). No es una inyección (la consulta va con parámetros); solo amplía la búsqueda de quien ya tiene sesión.
3. **Un producto que no se vende por la web igual puede mostrarse en "Precios y packs".** El bloque muestra lo que el local eligió; el plan no pide filtrarlo por canal. Si al reservar no se puede comprar por la web, lo dice el cálculo con el error claro.
4. **Archivar solo las promociones vencidas** (como dice el plan): una promoción en pausa que nunca se usó queda en la lista con el filtro "Pausadas". **Confirmado por el usuario el 2026-12-05:** se mantiene así.
5. **Datos de prueba.** Los precios y las promociones de las pruebas son inventados; los reales son configuración del cliente (`18`, 2.2).
