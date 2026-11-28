# Operar con PIN y cambiar de operador

En un **puesto del local** no se ingresa con usuario y contraseña: cada persona elige su nombre e ingresa su **PIN**. Así queda registrado quién hizo cada cosa, aunque no sea quien venía operando.

## Empezar a operar

1. En el puesto, mirá la pantalla **¿Quién opera?**: ahí solo se ve la lista de las personas de esa sede que tienen PIN.
2. Tocá **tu nombre**.
3. Ingresá tu **PIN** con el teclado de la pantalla y tocá **Ingresar**.

Quedás como **operador activo**.

## Cambiar de operador

Tocá **Cambiar de operador** arriba. Se cierra tu sesión y la pantalla vuelve a ofrecer la lista. Si no tocás nada durante **5 minutos**, el puesto se cierra solo.

## Qué se ve en un puesto

Solo lo necesario para operar. **Configuración, personal y roles, auditoría y reportes de dinero no existen** en un puesto: para eso hace falta ingresar con usuario y contraseña desde otro dispositivo.

## Tu PIN

- Son de **4 a 6 números**. No se aceptan los obvios (todos iguales, como 1111, o en secuencia, como 1234).
- Lo fijás vos desde **Mi perfil** (ingresando con tu usuario) o te lo fija alguien con permiso, desde tu ficha.
- Si te equivocás **5 veces** seguidas, tu PIN se bloquea 15 minutos. Ver "Si te bloqueaste u olvidaste la contraseña".

<!-- ref: src/core/staff-auth/pin-login.ts, src/core/staff-auth/pin.ts, src/modules/staff-auth/actions/operator-actions.ts, src/modules/staff-auth/components/operator-picker.tsx, src/app/admin/operador/page.tsx -->
