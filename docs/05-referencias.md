# Referencias

## Neftis (competencia)

- Empresa que provee este mismo tipo de servicio, **no personalizado**: una plataforma de gestión por un lado y una plataforma de menú por otro. El local actual los usa, entrando por un Linktree (link.ee).
- Es la competencia directa; **no es base, ni requisito, ni integración**. Sirve solo para detectar qué puntos hay que cubrir.
- Se venden a otros locales (es un producto para vender), a diferencia de nuestra idea: una web personalizada con dominio propio.
- **Exportación (resuelto):** Neftis permite exportar sus clientes, así que para la migración alcanza con un importador. Los clientes vuelven a crear su usuario y lo vinculan a su DNI ya cargado (ver `14`, sección 2.2).
- Qué cubre exactamente hoy en el local (caja, facturación, carta, reservas, fidelización): a relevar con el cliente.

### Lo que el cliente le critica a Neftis (2026-11-13)

- Le resulta **complejo, complicado y difícil de seguir**, sobre todo para **cargar reservas**.
- Tiene **demasiados módulos que ni se sabe para qué están** (transporte, pacientes, etc.), que no tienen nada que ver con el negocio.
- En algunas pantallas de gestión hay **tanta información que el usuario se marea**.

De ahí salen los principios de UX de `00-contexto-y-decisiones.md` (sección 5): **Family Jump tiene que ser lo más sencillo, gráfico y fácil de leer posible.**

## Vendty (referencia para gastronomía)

- Mencionado por el usuario como "Vend.t": por lo que encontré, es **Vendty**, un POS en la nube de Bogotá, Colombia, para restaurantes, cafeterías y comercio. Cubre pedidos, punto de venta, tienda virtual e inventario, con facturación electrónica para la DIAN.
- El usuario vio videos y le pareció **cómodo** y que resuelve bien muchos problemas de la gastronomía. Se toma como **referencia de usabilidad y de flujos gastronómicos**.
- Su facturación electrónica es colombiana (DIAN): no aplica. La nuestra es ARCA.
- Pendiente: revisar en detalle sus flujos (mesas, comandas, división de cuentas, caja) al investigar para la entrega 2 y para la skill de gastronomía.
- **Modelo de productos** (según lo que vio el usuario en sus videos): productos completos de reventa, productos con receta, combos, variaciones en productos y en combos, elaboraciones propias con ingredientes, e ingredientes comprados con distintas unidades, precios y proveedores. Es la base de la sección 12 de `09`.

### Observaciones de las capturas (`design-references/gastronomia/`, 2026-11-13)

- **Productos:** seis tipos (único, ingrediente, compuesto o receta, combo, subreceta, variaciones). La equivalencia con nuestro modelo está en `09`, sección 7. Las subrecetas también se usan como **adiciones** con precio ("Adic. crema", "Adic. brownie").
- **Carga de comanda (punto de venta):**
  - A la izquierda, grilla de productos por categoría, con buscador por nombre, código o código de barras.
  - A la derecha, la cuenta: mesa y piso, comensales (+/−), número de orden, cambiar mesa, ítems, descuento, propina y botón grande de pagar.
  - Acciones: vendedor, promoción, cliente, nota para la factura, etiqueta, reimprimir comanda, cancelar pedido y **dividir**.
  - La caja colombiana suma el impuesto aparte; en Argentina el precio a consumidor final ya incluye IVA.
- **Plano del salón:**
  - Vista de lista o de plano, con pestañas por piso o sector (1er piso, piso 2, VIP).
  - Las mesas ocupadas cambian de color y muestran el **total de la cuenta abierta**; se toca una mesa para abrir su cuenta.
  - Modo "acomodar el salón" para mover mesas, mesas de distintas formas, elementos decorativos y zoom.
  - Panel de **venta rápida** sin mesa.
- Todo esto se usa como inspiración para la entrega 2: es una pantalla de escritorio, y la nuestra tiene que nacer mobile first.

## Dinner

Programa que mencionó la clienta (Gaby) para gestionar mesas. **Solo referencia.**

## Altitude Belgrano — https://altitudebelgrano.com/

Referencia de diseño y estructura preferida por el usuario ("web de una página de salto súper profesional con un diseño muy bueno").

**Hallazgos (revisados el 2026-11-04):**
- La web institucional es **WordPress** con un constructor visual, hecha con plantilla.
- El botón "Tickets" va a **ROLLER** (`checkout.roller.app`), un software genérico para parques con su logo; la compra dice "verificá que hayas ingresado desde nuestro sitio oficial" porque estás en otro dominio.
- La exención (consentimiento) está en `waiver.roller.app`; la cuenta de cliente en `active8pos.com`. O sea, **cuatro dominios**: está tan fragmentado como Neftis. Nuestra ventaja es todo bajo un dominio y una cuenta.

**Qué tomar como inspiración (estructura y nivel visual, no copiar diseño ni imágenes):**
- Video de portada, grilla de tarjetas grandes con foto y título fuerte (Tickets, Cumples y Eventos, Atracciones, Family Pack, Gift Cards).
- Promos muy a la vista; botón "Comprá tickets" siempre presente; botón flotante de WhatsApp; preguntas frecuentes; sucursales; franquicias.
- Menú: Tickets, Cumples, Eventos, Atracciones, Preguntas frecuentes, Contacto.

**Funcionalidad vista, relevante para el modelo de datos:**
- Productos por zona con rango de edad (Jump 60 min para mayores de 6 y adultos; Kids Zone de 2 a 5 años).
- Promos con restricción horaria que se cierran solas ("Ventas en línea cerradas"): 2x1 de lunes a viernes hasta las 15 hs (sin feriados), 3x2 viernes 20 hs y fines de semana antes de las 14 hs.
- Packs grupales (Family Pack 5x4) y gift cards.
- Aviso de check-in 30 minutos antes; prohibido ingresar alimentos y bebidas.
- Medias antideslizantes obligatorias, no incluidas en el ticket.
- Compra en 4 pasos: fecha, productos, datos, pago.
- Venta de tickets únicamente online.

## conmomet (sistema propio del usuario)

Ubicación: `/Users/lucascastro/ProjectsLucaster/conmomet`. **Solo lectura y solo como referencia de experiencia**; no se copia código. Se toma como referencia para:
- **Alojamiento y despliegue:** dos ambientes en Railway, `main` con imagen de Docker y deploy manual, `develop` automático (ver `02`, sección 7).
- **Roles y permisos:** un rol por usuario, permisos por usuario además del rol, y la jerarquía de roles con `key`, `level` e `is_system` que se agregó después de dos problemas reales en producción. Análisis y adaptación en `15-roles-y-permisos.md`.
- **Pruebas:** tiene una suite de integración y un plan de pruebas propio. La base de pruebas se arma corriendo todas las migraciones.
- **Centro de ayuda:** un tema en Markdown por flujo, con un índice y palabras clave, y la regla de actualizarlo en el mismo cambio que el código. Se replica (ver `17-ayuda.md`).
- **Integración con ARCA:** su plan de facturación (ticket de acceso, emisión sin duplicar, fechas, certificados, puntos de venta) se revisó el 2026-11-15 y lo que aplica quedó en `04`, sección 10.
- **Personal y sueldos (a futuro):** ya resuelve liquidaciones de jornalizados y mensualizados, préstamos, vacaciones, aguinaldo y asistencia. Es la referencia de experiencia para el plan de sueldos (ver `16-gestion-de-personal.md`).

## menu-qr (sistema propio del usuario)

Ubicación: `/Users/lucascastro/ProjectsLucaster/menu-qr`. Es un sistema de gestión de restaurante (carta QR, pedidos, caja, stock, costeo, proveedores), **no** de parques. Se usa solo como **referencia de ejemplos y experiencia**: **no se integra ni se reutiliza su código** (decisión del usuario); el desarrollo de Family Jump es completamente nuevo. Detalle técnico y comparativa en `02-arquitectura.md`.

Archivos de interés para consultar como ejemplo:
- `prisma/schema.prisma`: modelos de caja (`CashSession`, `CashMovement`, `CashAccount`), proveedores (`Supplier`, `IngredientSupplierPrice`, `IngredientPriceHistory`), recetas (`Recipe`, `RecipeIngredient`), pedidos (`Order`, `OrderItem`).
- `docs/product-advisor.md`: rol de asesor gastronómico (semilla de la skill).
- `docs/project-guide.md`: convenciones del proyecto.

**Street Flame** es la instancia de menu-qr en uso. Su costeo (ingredientes, recetas con merma, precios por proveedor con marca e historial) es la base de experiencia para inventario, que **hay que mejorar** (ver `09`, sección 12): allá las recetas solo calculan costos y no descuentan ingredientes, no hay sub-recetas, los combos son simples y las unidades son de EE.UU. Mejoras confirmadas por el usuario: combos, variaciones y modificaciones, **notas en la comanda**, descuento real de ingredientes y unidades argentinas.

Lo que el cliente le critica a Neftis sobre reservas: pide los datos del cliente al reservar y **los vuelve a pedir** al cargar los packs; y no autocompleta a un cliente que vuelve.

El usuario también mencionó que **pasará otro sistema propio** para mostrar cómo maneja proveedores (productos por proveedor, precio por proveedor, comparación y evolución de precios) como referencia, no para tomarlo directamente.
