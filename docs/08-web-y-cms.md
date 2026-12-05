# Web institucional y gestor de contenidos (CMS)

## 1. Lo decidido por el usuario (2026-11-13)

- La web es una pieza central: hay que dedicarle **mucho al diseño** y **mucho a la gestión de contenidos**.
- El cliente tiene que poder **agregar banners promocionales, fotos y videos, y modificar los textos de la web**, con **total autonomía**.
- La web y la gestión de reservas forman la **primera entrega** al cliente (ver `06`). Dentro de esa entrega, **lo más importante son las reservas**: el CMS se entrega junto si llega a tiempo, y si no, unas semanas después (ver `10`, sección 5.3). El diseño y el tema de la web sí van temprano, porque la reserva online los necesita.

## 2. Principio: autonomía total sin romper el diseño

El cliente edita todo, pero dentro de un diseño que no se puede romper: bloques con estructura fija, recortes de imagen con proporciones definidas y límites de caracteres donde el diseño lo necesita. Así puede cambiar la web todos los días sin depender de nosotros y sin que se vea mal en el celular.

## 3. Funcionalidades

**Páginas armadas con bloques**
- Bloques posibles: portada (imagen o video), banners y promociones, **grilla de tarjetas** (accesos y promos), packs y precios, galería, **grilla de atracciones**, cumpleaños y eventos, **preguntas frecuentes por secciones**, **formulario de consulta**, contacto y mapa, botón de reserva. La estructura y la estética toman como referencia Altitude Belgrano, adaptadas a la marca del cliente (ver `11`).
- Se pueden agregar, reordenar, ocultar y duplicar.
- Los bloques de **packs, precios y promociones leen el catálogo real**: no se cargan a mano en la web, así nunca muestran un precio distinto al que se cobra. **Construidos en la etapa 3 (2026-12-05):** "Precios y packs" (hasta 8 productos, «Desde $X» o el detalle por regla) y "Promociones" (las activas marcadas para la web, hasta 8, que aparecen y desaparecen solas); ver `etapas/etapa-3-catalogo-precios-y-promociones.md`, CA7.

**Banners promocionales**
- Imagen para escritorio y para celular, texto, botón con link (a un pack, a la reserva, a una promo).
- **Programación desde/hasta**, orden y prioridad: el banner aparece y desaparece solo.

**Biblioteca de medios**
- Subida de fotos y videos, recorte según la proporción que pide cada bloque, optimización automática (formatos modernos y tamaños por pantalla), texto alternativo, carpetas o etiquetas.
- Videos: subirlos (con límite de tamaño y compresión) o enlazarlos desde YouTube o Vimeo. **A definir.**

**Textos**
- Todos los textos de la web editables, con texto enriquecido acotado (negrita, links, listas).

**Publicación**
- Borrador, **vista previa** y publicar.
- Historial de versiones con posibilidad de volver atrás.

**SEO y datos generales**
- Por página: título, descripción e imagen para compartir en redes. Sitemap y datos estructurados de negocio local.
- Horarios, dirección, redes, WhatsApp, logos y colores salen de la configuración de negocio (ver `02`, sección 8).

**Permisos**
- Un rol de **editor de contenidos** (por ejemplo, alguien de marketing) separado del admin.

Los textos legales de consentimiento **no** se editan acá: tienen su propio ABM versionado.

## 4. Propuestas técnicas de Claude (a confirmar)

- **CMS propio integrado**, no un CMS externo. Es coherente con la instancia por cliente: misma base, mismo inicio de sesión, y los bloques leen datos vivos (packs, precios, promos vigentes, disponibilidad). Un CMS externo sumaría otro servicio y otro login por cliente, y sus bloques no leerían el catálogo directamente.
- **Bloques tipados**: cada bloque tiene su esquema y su validación, y se guarda en la base; el tema define cómo se ve.
- **Medios en R2** con procesamiento de imágenes.
- **Páginas pre-renderizadas**: carga rápida y buen SEO. Se regeneran al **publicar**, al **cambiar un precio o una promo** que la página muestra, y **por tiempo** cuando empieza o vence un banner o una promo (si no, un banner programado no desaparecería solo).
- Cada bloque guarda la **versión de su esquema**, para que el historial se pueda seguir abriendo cuando un bloque cambia.

### Reglas de seguridad del CMS (revisión del 2026-11-14, aceptadas; detalle en `14`, sección 7)

- **Texto enriquecido saneado**: solo las etiquetas permitidas (negrita, links, listas).
- **Videos** de YouTube o Vimeo por identificador; no se acepta HTML ni `iframe` libre.
- **Subidas**: tipo validado por contenido, límite de peso, imágenes re-codificadas (se pierde la ubicación GPS de las fotos), sin SVG.
- **Vista previa** de borradores solo con sesión.
- **Formulario de consulta** con captcha y límite de envíos.
- **Píxel de Meta y Analytics** configurables por identificador (no como código libre), con aviso de cookies.

### Sumado en la revisión

- **Página de ayuda con preguntas frecuentes** (pedido del usuario, 2026-11-14): explica cómo se hace cada paso. Tiene **dos fuentes** (decidido): las preguntas de cómo funciona el sistema las mantenemos nosotros y se actualizan con cada versión; las del local las carga el local desde una pantalla simple. El local **ordena todas** (ver `17`, sección 3). La página sale con las reservas, antes que el resto del CMS.
- **Pie legal**: botón de arrepentimiento y Data Fiscal, si el abogado y el contador confirman que corresponden (`14`, sección 11).
- **Fotos de menores**: el cliente necesita autorización de uso de imagen; a ver con su abogado.
- Después de la visita, un email con el pedido de **reseña en Google** (va con los avisos, no con el CMS).

## 5. Diseño

- Nivel visual de referencia: Altitude Belgrano (ver `05`).
- Antes de programar, una etapa de diseño: identidad visual con el material del cliente, design system y maquetas de las páginas clave (inicio, reserva, cumpleaños, cuenta).
- **Pensada primero para celular**, que es donde entra la mayoría del tráfico.

## 6. A confirmar

1. Videos subidos o embebidos (YouTube o Vimeo).
2. Quién del cliente va a editar la web (define roles).
3. ¿Hace falta una sección de novedades o blog?
4. ¿Popups promocionales además de banners?
5. ¿Solo español?

## 7. Esfuerzo estimado (primera pasada)

| Parte | Semanas |
|---|---|
| Diseño: identidad, design system, tema y maquetas | 1,5–2 |
| CMS: bloques, banners programados, biblioteca de medios, borrador y vista previa, versiones, SEO | 2–3 |

Esta primera pasada quedó reemplazada por `10`: diseño y tema ≈ 1,2 semanas (más el design system de la etapa 0) y CMS ≈ 2 semanas.
