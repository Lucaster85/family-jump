# Impresión de tickets y comandas

> Investigación del 2026-11-14 a pedido del usuario. Precios relevados ese día; **verificarlos antes de contratar**.
>
> **Contexto (del usuario):** en la entrega 1 solo se imprimen **tickets del salto**; las comandas llegan con la gastronomía (entrega 2). El usuario **no está físicamente con el cliente**: toda instalación se hace por **escritorio remoto**.

## 1. El problema

Una web no puede mandar trabajos a una impresora del local por sí sola: el navegador solo ofrece el diálogo de impresión. Hay cuatro caminos: el navegador en modo kiosco, un servicio en la nube con un agente local (PrintNode), un agente local al que le habla el navegador (QZ Tray, JSPrintManager) o imprimir directo a impresoras de red que lo permiten (Epson ePOS, Star WebPRNT). Una quinta opción es un agente propio.

## 2. Opciones relevadas

| Opción | Cómo funciona | Costo | Instalación remota | Ventajas | Contras |
|---|---|---|---|---|---|
| **Navegador en modo kiosco** (`--kiosk-printing` en Chrome o Edge) | Un acceso directo abre la app con un parámetro que imprime sin diálogo en la impresora predeterminada | **Gratis** | Muy fácil: crear un acceso directo y fijar la impresora predeterminada | Cero costo, cero software extra | Solo Windows; **una sola impresora** (la predeterminada); afecta a todo el perfil del navegador; hay reportes de fallas según la versión; imprime HTML vía driver (sin control fino de corte o cajón) |
| **PrintNode** | Un cliente liviano en la PC del local se conecta a la nube de PrintNode; **nuestro servidor** manda el trabajo por API | Lite gratis (50 impresiones/mes, 1 PC); **Essential USD 9/mes** (5.000 impresiones, 3 PC); **Standard USD 29/mes** (25.000, 5 PC); Integrator USD 60/mes (20 subcuentas). **Un mes gratis** sin límite para probar | Fácil: instalar el cliente y vincularlo; después todo se administra desde la nube | Imprime desde el servidor (no depende del navegador abierto); varias impresoras; impresión cruda ESC/POS (corte, cajón) o PDF; robusto | Costo mensual por cliente; depende de un tercero y de internet |
| **QZ Tray** | Programa local; el navegador le habla por WebSocket en la misma PC | Gratis **con ventanas de confirmación**; impresión **silenciosa** requiere certificado: Premium Support ≈ **USD 599 a 749 por año** (las fuentes difieren) | Media: instalar el programa y el certificado | Código abierto, maduro, impresión cruda | Sin pagar, pide confirmación en cada impresión (inaceptable en caja); depende de la PC y el navegador abiertos |
| **JSPrintManager** (Neodynamic) | Similar a QZ Tray | Licencia por app web y servidor: ≈ **USD 490** el paquete básico (pago único, según revendedor) | Media | Impresión cruda sin diálogo | Licencia por servidor: con una instalación por cliente, se paga por cliente |
| **Epson ePOS SDK / Star WebPRNT** | El navegador imprime directo a una impresora **de red compatible** | Gratis (SDK del fabricante) | Configurar la impresora en red (habilitar ePOS) | Sin software en la PC | **Solo ciertos modelos**; la web es HTTPS y la impresora local no: hay que configurar certificado en la impresora; los navegadores están restringiendo el acceso de sitios públicos a la red local (pide permiso o se bloquea). Riesgoso |
| **Agente propio** | Un servicio nuestro en la PC del local, conectado a nuestro servidor; manda ESC/POS a cada impresora | Sin costo mensual; **desarrollo** (ya está en el plan como tarea 6.15, XL) | Instalar un servicio de Windows, una vez; se actualiza solo | Control total; varias impresoras y ruteo por sector; sirve a todos los clientes | Hay que desarrollarlo y mantenerlo; probarlo con hardware real a distancia |

Descartados: **WebUSB / Web Serial** (en Windows obliga a reemplazar el driver de la impresora; frágil para hacer a distancia).

## 3. Decisión (usuario, 2026-11-14)

**Se arranca con PrintNode.** El **agente propio** se ve más adelante y **solo si hace falta por costos** (confirmado el 2026-11-14): no es un objetivo en sí mismo. La recomendación de abajo queda como fundamento.

Datos aportados por el usuario:
- **Qué se imprime:** tickets fiscales, comandas y **pre-tickets** (resumen de la cuenta del restaurante). **No** se imprimen pulseras.
- **Conexión:** las impresoras están por cable (USB). La de cocina podría ir **por red**, para no tener una computadora en la cocina.
- **Volumen:** más de 50 por día, así que hace falta un **plan pago**.
- **Equipos:** las PC usan **Windows**. Hoy no usan tablets para tomar pedidos, pero **podría pasar más adelante**.

Consecuencias (criterio de Claude):
- **Una sola PC alcanza:** el cliente de PrintNode publica todas las impresoras instaladas en esa PC, incluida una impresora de red de la cocina. No hace falta una computadora en la cocina.
- **Tablets y celulares a futuro:** como el trabajo sale desde nuestro servidor, una tablet o el celular de un mozo puede disparar la impresión sin drivers ni software en el dispositivo. El modo kiosco no lo permitiría.
- **Plan:** con solo tickets del salto (entrega 1), probablemente alcance **Essential (USD 9/mes, 5.000 impresiones)**. Con comandas y pre-tickets (entrega 2), puede hacer falta **Standard (USD 29/mes)**. Se ajusta con el volumen real del mes gratis de prueba.
- **Impresión cruda (ESC/POS):** la mayoría de las térmicas de 80 mm la soportan, pero hay que **confirmar el modelo**.

## 3.b. Recomendación de Claude (fundamento de la decisión)

**Entrega 1 (tickets del salto, una impresora en recepción): PrintNode, detrás de una interfaz propia** (`PrintProvider`, igual que la facturación).
- Es lo más confiable para alguien que **instala a distancia**: se instala el cliente una vez por escritorio remoto y después todo se maneja desde la nube.
- Imprime **desde el servidor**: el ticket sale aunque la pantalla de recepción se cierre o se recargue.
- Permite **impresión cruda** (corte de papel, apertura del cajón de dinero, útil para el bloque B de cobro presencial).
- Costo bajo: Essential (USD 9/mes) o Standard (USD 29/mes) según el volumen; el mes gratis sirve para probar con la impresora real.
- **Plan B gratuito** si PrintNode falla o no se quiere pagar: modo kiosco del navegador, que alcanza con una sola impresora.

**Entrega 2 (comandas por sector, varias impresoras): decidir entonces** entre seguir con PrintNode o desarrollar el **agente propio**. Gracias a la interfaz, el cambio no toca la aplicación. El criterio: costo mensual acumulado (una cuenta por cliente o el plan Integrator) contra el esfuerzo de desarrollar y mantener el agente.

**Ticket fiscal:** con **factura electrónica** (recomendado en `04`), el ticket con el QR de ARCA se imprime en cualquier térmica con cualquiera de estas opciones. Si el contador exigiera **controlador fiscal**, la impresión fiscal va por el protocolo del fabricante (Hasar o Epson) y requiere sí o sí un agente local.

## 4. Impacto en el plan

- Nueva tarea en la entrega 1: **"Impresión de tickets con PrintNode detrás de `PrintProvider`"**, tamaño **M**, dentro del bloque A (check-in) o B (cobro presencial).
- La tarea 6.15 (agente propio) queda **condicionada**: se sigue con PrintNode también en la entrega 2, y el agente solo se desarrolla si el costo mensual acumulado lo justifica.
- La clave de PrintNode va en variables de entorno. Un reintento no debe imprimir dos veces el mismo ticket, y una falla de impresión no frena la venta.

## 5. Datos que faltan

1. **Marca y modelo** de cada impresora (recepción, caja, cocina), para confirmar que aceptan ESC/POS.
2. ¿El contador exige **controlador fiscal** o alcanza con factura electrónica?

Resueltos el 2026-11-14: conexión (USB; cocina quizás por red), volumen (más de 50 por día: plan pago), pulseras (no), sistema operativo (Windows; tablets quizás a futuro).

## Fuentes

- [PrintNode – precios](https://www.printnode.com/en/pricing)
- [QZ Tray – Premium Support](https://buy.qz.io/Premium-Support-_p_13.html) · [QZ Tray – firma y certificados](https://qz.io/docs/Signing) · [iTechGuides – QZ Tray](https://www.itechguides.com/products/qz-tray/)
- [Neodynamic – JSPrintManager](https://neodynamic.com/products/printing/js-print-manager/buy) · [ComponentSource – precios JSPrintManager](https://www.componentsource.com/product/jsprintmanager/prices)
- [Epson ePOS SDK](https://download4.epson.biz/sec_pubs/pos/reference_en/technology/epson_epos_sdk.html)
- [SKU Labs – impresión sin vista previa en Chrome](https://help.skulabs.com/en/articles/4151283-print-locally-without-a-print-preview-popup-using-chrome-on-windows) · [ChurchSuite – impresión silenciosa](https://support.churchsuite.com/article/699-silent-browser-printing) · [Chromium – reporte de falla de `--kiosk-printing`](https://groups.google.com/a/chromium.org/g/chromium-bugs/c/BW_OjJSj4qk)
