# Datos y marca del negocio

Acá se cargan los datos que aparecen en la web, en los emails y en el sistema: el **nombre comercial**, el **logo**, los **colores**, el **contacto** y las **redes**. Los cambios se ven **enseguida**, sin que haga falta hacer nada más.

Necesitás el permiso **Configuración del negocio**.

## Cambiar los datos

1. Entrá a **Más → Datos y marca**.
2. Cada sección se guarda por separado: **Nombre comercial**, **Logo**, **Colores**, **Contacto** y **Redes sociales**.
3. Cambiá lo que necesites y tocá el botón **Guardar** de esa sección.

## El logo

Tocá **Subir logo** y elegí una imagen **JPG, PNG o WebP** de hasta 10 MB. El sistema la prepara en varios tamaños y le saca los datos ocultos (como la ubicación de una foto).

## Los colores

Escribí cada color como **#** y seis letras o números (por ejemplo **#1e40af**). Debajo ves una **vista previa** de los botones con los colores elegidos, **antes de guardar**. El texto de los botones se pone solo en blanco o negro, el que mejor se lea. Al guardar, **toda la aplicación** cambia de color en el pedido siguiente.

## Seguridad

En **Más → Seguridad** se ajustan los valores del PIN (largo, intentos y bloqueo), de los puestos, de las sesiones y de las contraseñas. Los valores que vienen de fábrica están pensados para un local común: **cambiarlos baja la seguridad si los hacés más permisivos**.

## Plataforma (solo superadmin)

Los **módulos prendidos** y el **tema** de la instalación los cambia únicamente el superadmin, desde **Plataforma**. El administrador del negocio no la ve.

Todos los cambios quedan en la **auditoría**, con el antes y el después.

<!-- ref: src/modules/settings/actions/settings-actions.ts, src/modules/settings/components/business-forms.tsx, src/modules/settings/components/security-form.tsx, src/modules/settings/components/platform-form.tsx, src/app/admin/configuracion/negocio/page.tsx, src/app/admin/configuracion/seguridad/page.tsx, src/app/admin/plataforma/page.tsx -->
