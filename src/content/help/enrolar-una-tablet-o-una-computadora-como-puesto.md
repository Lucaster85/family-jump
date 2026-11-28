# Enrolar una tablet o una computadora como puesto

Un **puesto** es la tablet o la computadora del local (por ejemplo, la de recepción) preparada para que el equipo opere con su **PIN**, sin tener que ingresar con usuario y contraseña cada vez. Se **enrola** una vez.

Necesitás el permiso **Dispositivos enrolados** y entrar con tu **usuario y contraseña** (no desde otro puesto).

## Enrolar

1. **Desde el dispositivo que va a ser el puesto**, ingresá con tu usuario y contraseña.
2. Entrá a **Más → Dispositivos** y tocá **Enrolar este dispositivo**.
3. Escribí un **nombre** (por ejemplo, "Recepción") y elegí la **sede**.
4. Tocá **Enrolar**.

El dispositivo guarda una credencial propia, que no se puede leer desde el navegador. **No hay una contraseña compartida del local.** Después cerrá tu sesión: el puesto queda esperando que alguien elija quién opera.

## Revocar

Si se pierde o se cambia un dispositivo: **Más → Dispositivos**, tocá **Revocar** en ese puesto. Deja de funcionar y se cierran sus sesiones al instante. La lista muestra el **último uso** de cada puesto.

## Cosas a tener en cuenta

- **Fuera de un dispositivo enrolado, el PIN no sirve para nada.**
- Cada puesto pertenece a una sede: solo ofrece a las personas que trabajan en ella.
- Enrolar y revocar quedan en la **auditoría**.

<!-- ref: src/core/staff-auth/devices.ts, src/modules/staff-auth/actions/device-actions.ts, src/modules/staff-auth/components/devices-manager.tsx, src/app/admin/dispositivos/page.tsx -->
