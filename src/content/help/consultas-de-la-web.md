# Consultas de la web

El bloque **Formulario de consulta** deja que la gente te escriba desde la web. Cada consulta llega a **Web → Consultas**: **no depende del email**, así que no se pierde nada aunque no haya servicio de correo.

Necesitás el permiso **Páginas de la web**, y el módulo **Web y contenidos** tiene que estar prendido.

## Para que el formulario se vea

Para evitar que lo llenen robots, el formulario usa **Cloudflare Turnstile**. Hace falta cargar dos claves, y **eso lo hace el superadmin**:

1. La **clave secreta** va en la variable `TURNSTILE_SECRET_KEY` del servidor.
2. La **clave pública** se carga en **Plataforma → Protección contra robots**.

**Sin las dos claves, el formulario no se muestra**: en su lugar, la página ofrece el teléfono y el WhatsApp del negocio (o no muestra nada si tampoco los cargaste).

## Leer las consultas

Entrá a **Web → Consultas**. Las más nuevas están arriba y las que todavía no abriste dicen **Nueva**.

- Tocá el **email** o el **teléfono** para responder.
- **Marcar como leída** (o como nueva) las ordena como quieras.
- **Borrar** elimina la consulta **con los datos de quien la escribió** y no se puede deshacer. Como tienen datos personales, conviene borrar las que ya respondiste.

Se ven las últimas 200 consultas.

<!-- ref: src/modules/web/actions/inquiry-actions.ts, src/modules/web/components/inquiry-form.tsx, src/modules/web/components/inquiries-manager.tsx, src/modules/web/inquiry.tsx, src/modules/web/inquiries.ts, src/core/providers/captcha/real.ts, src/app/admin/web/consultas/page.tsx -->
