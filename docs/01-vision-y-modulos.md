# Visión y mapa de módulos

Una sola plataforma, una sola marca y una sola cuenta de cliente, que se ve distinta según quién la use:

| Quién | Qué ve | Dispositivo |
|---|---|---|
| Público y clientes | Web institucional, packs, reservas, carta, cuenta familiar, consentimientos, puntos | Celular o PC |
| Personal del local | Recepción y check-in, caja, mozos, pantalla de cocina y barra | Tablet, PC de caja, celular |
| Administración | Configuración, facturación, compras, marketing, reportes | PC |

**Prioridad:** MVP = núcleo para operar · v1 = sistema completo · Después = puede esperar.

> Las notas posteriores del usuario (pagos parciales, Mercado Pago, cuenta única en el check-in, gift cards con diseño, sectores de comanda, cortesías y consumo interno, stock diferido en cumpleaños, descuentos, importación de contingentes e inventario valorizado) amplían varios módulos de esta lista. Están detalladas en `07-requisitos-turnos-y-gastronomia.md`. El **inventario** pasa a ser parte del núcleo.

## Núcleo (siempre presente)

Clientes, catálogo de productos genérico, ventas, cobros, cajas, comprobantes/facturación, roles y permisos, proveedores y compras, stock, reportes, marca y web institucional. **El núcleo no asume que se venden saltos ni comida.**

## Módulos (se prenden por instalación)

### A. Web pública y portal del cliente (MVP)
- Web institucional con **gestor de contenidos propio**: el cliente edita con total autonomía banners promocionales, fotos, videos y textos (galería, packs, horarios, reglas, preguntas frecuentes, eventos). Es parte de la **primera entrega**. Detalle en `08-web-y-cms.md`.
- **Cuenta familiar**: un adulto responsable con uno o más saltadores (hijos), cada uno con su fecha de nacimiento. Se entra con **Google** (un toque) o creando un usuario con email.
- **Consentimientos digitales**: deslinde firmado en pantalla. Guarda la versión exacta del texto, fecha y hora, IP y firma, con vencimiento configurable. Se firma una vez y sirve para todas las visitas.
- Opt-in de marketing explícito (hay datos de menores: Ley 25.326).

### B. Reservas de salto (MVP)
- Productos por zona y rango de edad (por ejemplo Kids Zone de 2 a 5 años), **turnos de una hora** (50 minutos de salto y 10 para desalojar, configurable), packs de 2 o 3 horas y pases de varias visitas (a confirmar si el cliente los vende).
- **Horarios y días de apertura configurables**, con excepciones por fecha (un lunes feriado que abre, un día que cierra).
- Precios por día, franja y feriado. Adicionales (medias: un producto con talles, sin control de stock en la entrega 1; ver `09`, sección 7.b).
- Promos con restricción horaria (por ejemplo "2x1 de lunes a viernes hasta las 15 hs") que se cierran solas fuera de horario. Packs grupales (Family Pack 5x4).
- **Disponibilidad con aforo** por franja y por zona. Bloqueos y cierres.
- Pago total o seña (Mercado Pago), con la opción de sumar gastronomía prepaga en el mismo checkout.
- Cancelación y reprogramación. Venta en mostrador (walk-in).
- Si la reserva no incluye gastronomía, se programa un voucher o promo automática.
- QR para reservar y pagar sin hacer fila. Aviso "presentate X minutos antes".

### C. Check-in y operación del salto (MVP)
- Escaneo del QR de la reserva: quién salta, quién es el responsable, estado de cada consentimiento. Si falta alguno, se firma ahí mismo en la tablet.
- Pulsera o color por turno, timer de turno con aviso de fin, **aforo en vivo**.
- **Tablero visual de franjas y aforo reservado** (decidido por el usuario: tiene que ser bueno y visual). Ver `09`, sección 6.2.b.
- **Registro de incidentes y lesiones**, atado al participante, la reserva y la firma vigente (sumado en la revisión del 2026-11-14). Ver `09`, sección 9.b.

### D. Gastronomía (v1, segunda entrega)
- Carta digital con categorías, productos, modificadores y combos.
- Sectores de producción (cocina y barra): el pedido se divide en comandas separadas, que se imprimen o se ven en una pantalla de cocina (KDS).
- Mesas, cuentas abiertas, QR en mesa para ver la carta, pedir y pagar. App de mozo en el celular.
- Detalle del funcionamiento en `03-gastronomia-comandas.md`.

### E. Caja / POS (v1)
- Venta en mostrador unificada: salto, gastronomía y productos (medias, merchandising).
- **Puntos de cobro configurables**: cada caja define qué unidades de negocio puede cobrar (ver `04-facturacion-y-contabilidad.md`).
- Apertura y cierre de caja con arqueo. Medios de pago: efectivo, débito, crédito, QR de Mercado Pago, transferencia.

### F. Facturación (v1)
Ver `04-facturacion-y-contabilidad.md`.

### G. Proveedores y compras (después del MVP, con base escalable)
- Proveedores, productos por proveedor, **precio por proveedor con historial**, comparación y evolución de precios.
- Facturas de compra, gastos, IVA compras.
- Referencia funcional: el sistema propio del usuario (modelos `Supplier`, `IngredientSupplierPrice`, `IngredientPriceHistory` en menu-qr).

### H. Eventos y cumpleaños (v1)
- Paquetes de evento: cantidad de saltadores, combo niños, combo adultos, espacio y duración. Seña, saldo y checklist.
- **Invitación digital**: el cumpleañero comparte un link; los padres de cada invitado confirman asistencia y firman el consentimiento antes de venir. Agiliza el check-in y cada invitado trae una familia nueva a la base (con opt-in).
- Posibilidad de factura A para eventos de empresas.

### I. Fidelización y vouchers (v1)
- Puntos por consumo y canje por horas de salto o productos, con aviso "podés canjear".
- Gift cards o vouchers con regalos (horas de salto), comprables desde la web. Cupones.

### J. CRM y automatizaciones (v1)
- Segmentos: cumpleaños de hijos en los próximos 30/60 días, familias inactivas, quienes nunca compraron gastronomía, etc.
- Automatizaciones: oferta de festejo antes del cumpleaños, voucher post-visita, recordatorio de turno, consentimiento por vencer.
- Canales: email y WhatsApp (API oficial de Meta, con plantillas). WhatsApp es solo canal de avisos; todo linkea a la web propia.

### K. Bandeja de mensajes unificada
Una bandeja única con conversaciones asignables, etiquetas, respuestas rápidas y la ficha del cliente vinculada.

| Canal | Viabilidad |
|---|---|
| WhatsApp, Instagram, Facebook Messenger | Viables con las APIs oficiales de Meta. Requieren cuenta comercial y aprobación de app (trámite), y regla de 24 horas para responder. |
| Email | Viable (Gmail API o IMAP/SMTP). |
| TikTok | **Riesgo**: la API de mensajes directos tiene acceso restringido; hay que confirmar si se puede obtener. |

Recomendación: empezar con Meta y email; sumar TikTok si se consigue el acceso.

### L. Redes sociales asistidas (Después, opcional)
Generación con IA de textos y calendario de publicaciones a partir de fotos, eventos y promociones.

### M. Reportes y administración (base desde el MVP)
- Usuarios y roles: admin, encargado, recepción, editor de contenidos; con la gastronomía, caja, mozo y cocina/barra. Un rol por persona, más permisos puntuales por persona (ver `15-roles-y-permisos.md`). Auditoría de acciones sensibles (anulaciones, descuentos).
- Tablero: ocupación, ventas por unidad de negocio y por canal, ticket promedio, productos más vendidos, facturación por tipo de comprobante.

### M.b. Ayuda (base, desde la entrega 1)
- **Web pública:** página de preguntas frecuentes que explica cómo se hace cada paso.
- **Sistema interno:** centro de ayuda como el de conmomet; cada funcionalidad agrega o actualiza su tema.
- Detalle en `17-ayuda.md`.

### N. Marca y configuración (base)
- Tokens de diseño (colores, tipografías, logos) y una carpeta de personalización por cliente.
- Precios, textos, horarios, reglas y datos fiscales en la base, editables desde el admin.
- Cada módulo se prende o apaga por instalación.

### O. Migración desde el sistema anterior (Neftis)
- Prioridad: clientes, hijos, cumpleaños y saldo de puntos de fidelización.
- **Resuelto:** Neftis permite exportar sus clientes, así que alcanza con un **importador**.
- Los clientes migrados **vuelven a crear su usuario** en la web y lo **vinculan a su DNI ya cargado**, para no volver a cargar sus datos (ver `14`, sección 2.2).
- Estrategia de transición posible: por partes cortas (web, reservas y check-in primero; caja y gastronomía enseguida) para que la convivencia de dos sistemas dure semanas y no meses.

### P. Gestión de personal (etapa siguiente, sin planificar)
- Pedido por el usuario el 2026-11-14; **no se entrega ahora**.
- Ficha de cada persona que trabaja en el local.
- **Fichaje desde el celular**, con control de **ubicación** para evitar fraude.
- **Liquidación de sueldos**, para **jornalizados** y **mensualizados**. Lleva un plan específico y meticuloso aparte.
- Notas y preguntas para planificarlo: `16-gestion-de-personal.md`.

## Referencias de funcionalidad vistas en Altitude

Productos por zona con rango de edad, promos con restricción horaria, packs grupales, gift cards, aviso de llegada anticipada, medias como producto aparte, compra en 4 pasos (fecha, productos, datos, pago). Detalle en `05-referencias.md`.
