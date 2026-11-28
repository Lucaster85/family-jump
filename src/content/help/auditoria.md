# Ver qué se hizo en el sistema (auditoría)

La auditoría es el registro de las **acciones sensibles** del sistema: quién hizo qué, cuándo y qué cambió. Sirve para aclarar dudas ("¿quién cambió este permiso?") y para tener un respaldo.

**Qué queda registrado:** altas, bajas y cambios de rol de las personas, los permisos de cada rol y los permisos extra, el reinicio de un PIN y los desbloqueos, los dispositivos enrolados y revocados, las autorizaciones con PIN, los cambios de configuración y los ingresos del superadmin.

**Qué no queda:** contraseñas, PIN, claves ni códigos. Esos datos nunca se guardan, ni siquiera en el "antes" y el "después".

## Cómo verla

Necesitás el permiso **Auditoría**. Si no lo tenés, la pantalla no aparece.

1. Entrá a **Más → Auditoría**.
2. Vas a ver las acciones de la más reciente a la más antigua, cada una con su tarjeta: qué se hizo, sobre qué, cuándo y quién.
3. Para **buscar algo puntual**, tocá **Filtros** y elegí una **Acción** o una **Persona**. Para volver a ver todo, tocá **Limpiar filtros**.
4. Tocá una tarjeta para ver el **detalle**: el estado **Antes** y **Después** del cambio, el motivo (si se cargó) y, si alguien autorizó la acción con su PIN, quién fue.

## Cosas a tener en cuenta

- El registro **no se puede editar ni borrar**, ni siquiera con el permiso de administrador.
- Una acción hecha por el sistema (por ejemplo, una tarea automática) figura como "El sistema".
- Si ves "—" en Antes, es que se creó algo nuevo; si lo ves en Después, es que se eliminó.

<!-- ref: src/core/audit/audit.ts, src/core/audit/queries.ts, src/app/admin/auditoria/page.tsx, src/app/admin/auditoria/[id]/page.tsx, src/modules/audit/components/audit-filters.tsx -->
