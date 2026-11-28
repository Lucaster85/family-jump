# Si te bloqueaste u olvidaste la contraseña

## Mi PIN está bloqueado

Después de **5 PIN incorrectos** seguidos, tu PIN se bloquea **15 minutos**. Si un puesto acumula muchos PIN incorrectos de varias personas, **todo el puesto** se bloquea 15 minutos.

- Esperá que pasen los minutos y volvé a probar, **o**
- Pedile a alguien con permiso de **Personal y roles** y de nivel mayor al tuyo que te **desbloquee** (en tu ficha, **Desbloquear**).

## Olvidé mi PIN

Pedile a esa misma persona que te **reinicie el PIN** desde tu ficha (**Fijar o reiniciar PIN**), o fijalo vos desde **Mi perfil** si ingresás con usuario.

## Olvidé mi contraseña

No hay recuperación por email. Pedile a alguien de **nivel mayor al tuyo** con permiso de **Personal y roles** que te genere una **contraseña temporal** (en tu ficha, **Nueva contraseña temporal**). Te la dan en mano, se muestra **una sola vez**, y la tenés que cambiar al entrar.

## Perdí el celular (segundo factor)

Si sos administrador: entrá con un **código de respaldo**. Si no los tenés, alguien de nivel mayor puede **reiniciar tu segundo factor** (en tu ficha) y lo configurás de nuevo la próxima vez que ingreses. El segundo factor del superadmin solo se reinicia desde el servidor.

Todo esto queda registrado en la **auditoría**.

<!-- ref: src/core/staff-auth/pin-login.ts, src/core/staff-auth/credentials.ts, src/modules/staff-auth/actions/staff-security-actions.ts, src/modules/staff/components/staff-detail.tsx -->
