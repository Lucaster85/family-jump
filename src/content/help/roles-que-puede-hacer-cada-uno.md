# Roles: qué puede hacer cada uno

Un **rol** es un conjunto de permisos con un nombre (Admin, Encargado, Recepción…). A cada persona se le asigna **un rol**; con eso se resuelve casi todo sin tocar permisos de a uno.

Necesitás el permiso **Personal y roles**.

## Cómo se ve

Entrá a **Más → Roles**: están ordenados por **nivel**, del más alto al más bajo. Tocá uno para ver sus permisos, **agrupados**, con un interruptor por cada permiso. Si un permiso lleva un **tope** (por ejemplo, el descuento máximo), aparece el campo para cargarlo.

## Editar un rol

1. Tocá el rol y prendé o apagá los permisos.
2. Tocá **Guardar rol**.

El cambio vale **desde el pedido siguiente** para todas las personas con ese rol.

## El nivel y la jerarquía

- Solo podés crear, editar o asignar roles de **nivel menor al tuyo**.
- **No podés dar un permiso que vos no tenés.**
- Los roles **de sistema** (Admin y Encargado) **no se borran ni cambian de nivel**; sí se les puede cambiar el nombre.
- **No se puede archivar un rol que tiene personas activas.**

## El rol «Editor de contenidos»

Es para alguien de marketing o comunicación que maneja la web **sin tocar nada más**. Viene con los permisos **Páginas de la web**, **Biblioteca de medios** y **Preguntas frecuentes de la web**, y por eso ve **solo el grupo Web** del menú (páginas, menú, banners, consultas, medios y preguntas frecuentes), su perfil y la ayuda. **No ve** personal, roles, dispositivos, auditoría ni configuración.

Como **Páginas de la web** también da acceso a **Consultas** (lo que escribe la gente en el formulario, con sus datos de contacto), conviene dárselo a alguien de confianza. Es un rol común, no de sistema: se le pueden sacar o agregar permisos como a cualquier otro.

## Ver quién puede hacer algo

Para saber **quién puede hacer una acción**, entrá a la pantalla de ese permiso: separa quién lo tiene **por su rol** y quién por un **permiso extra**.

<!-- ref: src/modules/staff/actions/staff-actions.ts, src/modules/staff/components/role-editor.tsx, src/core/staff/hierarchy.ts, src/core/auth/permissions.ts, src/app/admin/roles/page.tsx, src/app/admin/roles/[id]/page.tsx -->
