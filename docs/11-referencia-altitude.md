# Referencia: Altitude Belgrano

> Relevado el 2026-11-14 de https://altitudebelgrano.com/ (inicio, cumples, eventos, atracciones, preguntas frecuentes).
>
> **Decidido por el usuario:** le gusta mucho la estética y cómo está armado el sitio, y quiere tomar toda la información que se pueda, **adaptada a la marca de Family Jump** (colores, logo y estética del cliente).
>
> **Criterio:** se toma la **estructura, el tipo de información y el nivel visual**. No se copian textos, imágenes, logos ni el diseño literal: es otra marca, y los textos de Family Jump los escribe o aprueba el cliente. Los precios y reglas de Altitude son solo ejemplos para el modelo.

## 1. Estética (para adaptar a Family Jump)

- **Cabecera** fija con logo a la izquierda y menú a la derecha; el botón **"Tickets"** destacado como píldora de color.
- **Portada** con video o carrusel a pantalla completa.
- **Franjas de color** que separan secciones (en Altitude, una franja naranja debajo de la portada).
- **Tarjetas grandes con foto** y título fuerte (Tickets, Cumples y Eventos, Atracciones, Family Pack, 2x1, 3x2, Gift Cards), con un **recurso gráfico propio** (en Altitude, franjas diagonales y una línea curva sobre la foto) y un ícono.
- **Encabezado de página** con foto de fondo y título grande en mayúsculas.
- **Pie** de color sólido con cuatro bloques: quiénes somos, dirección con "cómo llegar", horarios, y **botones grandes en píldora** (comprar tickets, cumples, exención, preguntas frecuentes).
- **Botón flotante de WhatsApp**.
- Tipografía en negrita e itálica, mucho color y fotos de gente saltando: transmite energía.

**Para Family Jump:** misma estructura, con su paleta, su logo y un recurso gráfico propio que reemplace las franjas diagonales. Lo definimos en la tarea 1.1 (diseño), con el material del cliente.

## 2. Mapa del sitio y bloques del CMS

| Página de Altitude | Qué tiene | Cómo lo resolvemos (bloques del CMS, `08`) |
|---|---|---|
| Inicio | Portada con video, bienvenida, tarjetas de accesos y promos, sucursales | Portada, texto, **grilla de tarjetas** (que pueden leer promos y packs del catálogo), banners |
| Tickets | Redirige a otro sistema (ROLLER) | **Nuestro flujo de reserva, dentro del mismo sitio** |
| Cumples | Tres tipos de cumpleaños con qué incluye y qué no, precios por día, formulario de consulta, preguntas frecuentes de cumples | **Paquetes de evento leídos del catálogo** + reserva online con seña (no un formulario de consulta) |
| Eventos | Eventos corporativos, team building, family day; formulario | Página con bloques de texto, galería y **formulario de consulta** |
| Atracciones | Grilla de atracciones con foto y una línea de descripción | Bloque **grilla de atracciones** editable |
| Preguntas frecuentes | Por secciones: ubicación, tickets, horarios, exención, indumentaria, edades, varios, cumpleaños | Bloque **preguntas frecuentes por secciones** |
| Contacto | Datos y formulario | Bloque de contacto y mapa |
| Exención | Otro sitio (waiver de ROLLER) | **Consentimiento dentro de la cuenta del cliente** |

**Bloques nuevos que salen de acá:** grilla de atracciones, preguntas frecuentes por secciones y formulario de consulta (con destino configurable: email o bandeja). Se suman a la lista de la tarea 1.4.

## 3. Información de negocio útil para el modelo

### Cumpleaños (ejemplo de Altitude)

Tres tipos: "Jump" (desde 7 años, 2 h), "Express" (en dos versiones, más cortos) y "Mini Kids" (3 a 6 años, 1,5 h). Lo que muestran y que **nuestro modelo tiene que poder representar**:

| Regla en Altitude | Dónde cae en el modelo (`09`) |
|---|---|
| Precio **por persona**, distinto según el día (lunes a jueves vs. fin de semana, feriados) | Reglas de precio sobre el producto del paquete |
| **Sala abierta o sala cerrada**, con precio distinto | Tipo de espacio en el paquete; el precio depende del espacio elegido |
| **Mínimo de invitados** (10) | Campo de mínimo en `event_packages` |
| **1 cumpleañero bonificado**; hasta 4 cumpleañeros por festejo | Regla de bonificación y máximo de cumpleañeros en el paquete |
| **2 adultos acompañantes gratis por cumpleañero** (no saltan; si saltan, pagan) | Acompañantes sin cargo en el paquete |
| **Extensiones** de 30 o 60 minutos | Adicionales del paquete (opciones con recargo) |
| Qué **incluye** (sala, entrada, medias, bebidas, snacks, pizza, invitación digital, animador) y qué **no** (torta, bolsitas) | Contenido del paquete (grupos y opciones) + texto descriptivo |
| Adicional "vaso de golosinas" con precio por unidad | Producto adicional del paquete |
| Algunos tipos **solo ciertos días u horarios** (por ejemplo, Mini Kids de 13 a 14 h, lunes a viernes) | Restricción de días y horario en el paquete |
| Edades permitidas; a los 3 años, solo Kids Zone; 1 adulto cada 3 chicos | Edades y zona del paquete; regla de adultos por chico |
| **Regalo:** un pase diario para el cumpleañero | Gift card automática al cerrar el evento |

**Campos a sumar a `event_packages`:** mínimo de invitados, cumpleañeros bonificados y máximo de cumpleañeros, acompañantes sin cargo, días y horarios permitidos, adultos por cada N chicos, y regalo automático (gift card). Lo de sala abierta o cerrada se resuelve con el espacio elegido y su precio.

### Entradas y promociones

- Hora de salto con precio único; **medias obligatorias** que se compran una vez y se reutilizan.
- Promos: **Family Pack 5x4**, **3x2** por temporada, **grupos de 10 pagan 8**, 2x1 en horario restringido. Todas entran en `promotions` (tipo "n por m", con ventana horaria y vigencia).
- Venta solo online, cupos limitados por franja.

### Operación y reglas

- **Horarios** distintos por día; se puede entrar hasta una hora antes del cierre (la última franja vendible).
- Llegar **20 minutos antes** (en Family Jump: 15, decidido).
- **Exención:** cada saltador la firma, puede firmarla el adulto a cargo, **vale 1 año**, online o en el ingreso. En cumpleaños, el adulto a cargo recibe un link y cada familia de invitado firma la suya (nuestra invitación digital con consentimiento).
- **Kids Zone** (2 a 6 años) con control de edad por documento y 1 acompañante con medias.
- Límite de peso (120 kg), sin comida externa, lockers, cafetería para los padres que esperan.

Todo esto alimenta el contenido de **preguntas frecuentes y reglas** que el cliente va a cargar en el CMS, y algunas validaciones: edad por zona, vigencia anual del consentimiento, última franja vendible.

## 4. Lo que hacemos mejor que Altitude

- **Un solo dominio y una sola cuenta:** Altitude reparte tickets, exención y cuenta en tres sistemas externos.
- **Cumpleaños reservables y pagables online**, con seña; en Altitude son un formulario de consulta.
- **Precios y promos leídos del catálogo:** en Altitude los precios están escritos a mano en el texto de cada página.
