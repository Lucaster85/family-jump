# Agregar una persona al equipo

Cada persona que trabaja en el local tiene una **ficha**: su nombre, su **rol** (que define qué puede hacer), sus **sedes** y, si va a entrar al sistema con usuario y contraseña, su **email**.

Necesitás el permiso **Personal y roles**.

## Agregar a alguien

1. Entrá a **Más → Personal** y tocá **Agregar persona**.
2. Cargá **nombre** y **apellido**.
3. Elegí el **rol**. Solo ves los roles de **nivel menor al tuyo**: no podés dar más poder del que tenés.
4. Elegí la **sede** donde trabaja.
5. Si va a **ingresar con usuario y contraseña** (por ejemplo, un encargado o un administrador), cargá su **email**: es su nombre de usuario y no hace falta que reciba correos. Quien opera solamente con **PIN** en la tablet o la computadora del local no necesita email.
6. Tocá **Agregar**. Se abre su ficha.

## Cambiar o desactivar a alguien

Abrí su ficha, cambiá lo que haga falta y tocá **Guardar cambios**. Para que deje de operar, apagá **La persona está activa**.

## Cosas a tener en cuenta

- Solo podés gestionar personas de **nivel menor al tuyo**.
- **Nadie puede cambiarse su propio rol.**
- **No se puede desactivar al último administrador activo**: el negocio siempre tiene que tener uno.
- Cada alta, cambio de rol y desactivación **queda registrado en la auditoría**.

<!-- ref: src/modules/staff/actions/staff-actions.ts, src/modules/staff/components/staff-manager.tsx, src/modules/staff/components/staff-detail.tsx, src/core/staff/hierarchy.ts, src/app/admin/personal/page.tsx -->
