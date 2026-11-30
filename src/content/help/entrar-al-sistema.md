# Entrar al sistema

Hay **dos formas de estar adentro** del sistema:

- **Con tu usuario y contraseña**, en cualquier dispositivo (tu celular, tu computadora). Ves todo lo que tu rol permite, incluidos reportes y configuración.
- **En un puesto del local** (la tablet o la computadora de recepción), eligiendo tu nombre e ingresando tu **PIN**. Ahí ves solo lo necesario para operar. Ver "Operar con PIN y cambiar de operador".

Esta explicación es para entrar **con usuario y contraseña**.

## Entrar

1. Abrí la dirección del sistema y entrá a **Ingresar al sistema**.
2. Escribí tu **email** (es tu nombre de usuario) y tu **contraseña**.
3. Tocá **Ingresar**.

Si todavía no tenías contraseña propia, alguien de tu equipo te va a dar una **contraseña temporal** en mano. Al entrar por primera vez, el sistema te pide que **elijas una propia** (al menos 10 caracteres). No se manda ningún email.

## El segundo factor (administradores)

Los **administradores** tienen un paso más: un **código de 6 dígitos** que muestra una aplicación en tu celular (Google Authenticator, Authy, 1Password…).

- **La primera vez** se configura: el sistema te muestra un código QR y, debajo, la clave. Escaneá el QR con la aplicación de códigos; si no podés, tocá **Abrir en la aplicación de códigos** o cargá la clave a mano, **sin espacios**, escribí el primer código que muestra y tocá **Confirmar**.
- Después te muestra **códigos de respaldo**: si perdés el celular, cada uno te deja entrar **una vez**. Se muestran **una sola vez**: anotalos en un lugar seguro.
- **Las veces siguientes**, ingresás el código que muestra la aplicación en ese momento.

## Tu perfil

En **Mi perfil** podés cambiar tu contraseña y fijar tu PIN. Al cambiar la contraseña se cierran tus otras sesiones.

## Cerrar sesión

Tocá **Cerrar sesión** arriba. La sesión se cierra sola a las **12 horas**, o a los **30 minutos sin usarla**.

<!-- ref: src/core/staff-auth/credentials.ts, src/core/staff-auth/sessions.ts, src/modules/staff-auth/actions/login-actions.ts, src/modules/staff-auth/components/staff-login-flow.tsx, src/app/admin/ingresar/page.tsx, src/app/admin/perfil/page.tsx -->
