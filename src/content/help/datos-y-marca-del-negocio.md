# Datos y marca del negocio

Acá se cargan los datos que aparecen en la web, en los emails y en el sistema: el **nombre comercial**, el **logo**, los **colores**, el **contacto**, las **redes** y los ajustes de la **web pública**. Los cambios se ven **enseguida**, sin que haga falta hacer nada más.

Necesitás el permiso **Configuración del negocio**.

## Cambiar los datos

1. Entrá a **Más → Datos y marca**.
2. Cada sección se guarda por separado: **Nombre comercial**, **Logo**, **Colores**, **Contacto**, **Redes sociales** y **Web pública**.
3. Cambiá lo que necesites y tocá el botón **Guardar** de esa sección.

## El logo

Tocá **Subir logo** y elegí una imagen **JPG, PNG o WebP** de hasta 10 MB. El sistema la prepara en varios tamaños y le saca los datos ocultos (como la ubicación de una foto).

## Los colores

Escribí cada color como **#** y seis letras o números (por ejemplo **#1e40af**). Debajo ves una **vista previa** de los botones con los colores elegidos, **antes de guardar**. El texto de los botones se pone solo en blanco o negro, el que mejor se lea. Al guardar, **toda la aplicación** cambia de color en el pedido siguiente.

## La web pública

La web (`/`) se arma con estos datos: el nombre y el logo van en la cabecera, y el pie muestra la **dirección** (con el enlace **Cómo llegar**), el **teléfono**, el **email**, las **redes** y los **horarios** que cargaste en **Horarios de apertura**.

En la sección **Web pública** de esta pantalla ajustás tres cosas:

- **Dirección del botón Reservar:** escribí una dirección del sitio (como **/reservar**) o una que empiece con **https://**. Si la dejás **vacía, el botón no se muestra** en ningún lado (cabecera, inicio y pie).
- **Nota del pie:** una frase corta que aparece en el inicio y en el pie (opcional).
- **Botón flotante de WhatsApp:** aparece en todas las páginas si cargaste un número de WhatsApp en **Contacto**. Podés apagarlo.

## Seguridad

En **Más → Seguridad** se ajustan los valores del PIN (largo, intentos y bloqueo), de los puestos, de las sesiones y de las contraseñas. Los valores que vienen de fábrica están pensados para un local común: **cambiarlos baja la seguridad si los hacés más permisivos**.

## Plataforma (solo superadmin)

Los **módulos prendidos** y el **tema** de la instalación los cambia únicamente el superadmin, desde **Plataforma**. El administrador del negocio no la ve.

Todos los cambios quedan en la **auditoría**, con el antes y el después.

## Reservas

Con el módulo de reservas prendido, la sección **Reservas** tiene:

- **Minutos para pagar una reserva web** (15): mientras tanto el lugar queda retenido.
- **Días hacia adelante que se pueden reservar** (90). Cambiarlo regenera los turnos.
- **Recepción vende el turno en curso hasta** (20 minutos después de empezar) y lo mismo para la **web** (0: solo turnos que no empezaron).
- **Personas por reserva web** (20): más que eso, por WhatsApp o en el local.
- **El cliente cambia el día u hora hasta** (24 horas antes) y **cuántas veces** (2).
- **Recordatorio** (24 horas antes).
- **Llegar minutos antes** (15): lo que propone la pestaña Salto de un producto nuevo.

<!-- ref: src/modules/settings/actions/settings-actions.ts, src/modules/settings/components/business-forms.tsx, src/modules/settings/components/security-form.tsx, src/modules/settings/components/platform-form.tsx, src/modules/web/public-site.ts, src/ui/frames/public-frame.tsx, src/app/admin/configuracion/negocio/page.tsx, src/app/admin/configuracion/seguridad/page.tsx, src/app/admin/plataforma/page.tsx, src/modules/settings/components/bookings-form.tsx -->
