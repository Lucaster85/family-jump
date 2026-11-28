# Copias de seguridad

Instructivo para nosotros. Cómo funcionan las copias y cómo **restaurar a mano**.

## Cómo funcionan

- **Todos los días a las 3 de la mañana** (hora de Argentina), `.github/workflows/daily-backup.yml` hace un volcado de la base de cada cliente, lo comprime, **controla que pese al menos 2 KB** (si no, falla y no sube nada), lo **cifra** con la clave propia de ese cliente y lo sube al espacio **privado** de R2, en `backups/<ambiente>/<fecha>.sql.gz.enc`.
- Se **borran las copias de más de 30 días**.
- **Un juego de secretos por cliente**: cada cliente es un *ambiente* de GitHub (*Settings → Environments*). Para sumar un cliente, se crea su ambiente con los secretos de abajo y se agrega su nombre a `matrix.environment` en los dos flujos.
- **Una vez por mes** (y a mano), `.github/workflows/restore-test.yml` baja la última copia, la descifra, la restaura en una MySQL temporal y comprueba que estén las tablas principales y que tenga migraciones aplicadas. Si falla, el flujo falla y GitHub avisa. **Una copia que no se puede restaurar no sirve**: no hay que ignorar ese aviso.

## Secretos de cada ambiente

| Secreto | Qué es |
|---|---|
| `BACKUP_DB_HOST`, `BACKUP_DB_PORT`, `BACKUP_DB_USER`, `BACKUP_DB_PASSWORD`, `BACKUP_DB_NAME` | Conexión de **solo lectura** a la base del cliente |
| `BACKUP_ENCRYPTION_KEY` | Clave de cifrado de las copias de este cliente. **Se guarda también en el gestor de contraseñas del equipo**: sin ella, las copias no se pueden abrir |
| `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Acceso al almacenamiento |
| `R2_PRIVATE_BUCKET` | El espacio **privado** (nunca el público) |

## Hacer una copia antes de un despliegue con migraciones

En GitHub: *Actions → Copia diaria de la base → Run workflow*. Esperar a que termine bien antes de desplegar. Está también en `despliegue.md`.

## Restaurar a mano

Necesitás: acceso al espacio privado de R2, la clave de cifrado del cliente, y un cliente de MySQL.

1. **Elegir la copia.** Listar las del cliente:
   ```bash
   aws s3 ls s3://$R2_PRIVATE_BUCKET/backups/production/ --endpoint-url $R2_ENDPOINT
   ```
2. **Bajarla:**
   ```bash
   aws s3 cp s3://$R2_PRIVATE_BUCKET/backups/production/<archivo>.sql.gz.enc . --endpoint-url $R2_ENDPOINT
   ```
3. **Descifrar y descomprimir** (pide la clave en la variable `BACKUP_ENCRYPTION_KEY`):
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_ENCRYPTION_KEY -in <archivo>.sql.gz.enc | gunzip > dump.sql
   ```
4. **Restaurar en una base vacía** (nunca encima de la de producción sin antes haber detenido `web` y `worker`):
   ```bash
   mysql -h <host> -u <usuario> -p -e "CREATE DATABASE restaurada CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
   mysql -h <host> -u <usuario> -p restaurada < dump.sql
   ```
5. **Verificar**: que estén las tablas y que `SELECT MAX(created_at) FROM __drizzle_migrations` coincida con la última migración del repositorio.
6. **Apuntar la app** a la base restaurada (variables `DATABASE_URL` y `MIGRATION_DATABASE_URL` en Railway) y desplegar; el servicio `web` aplica las migraciones que falten al arrancar.

## Registro de errores y salud

- **Errores:** Sentry (servidor y worker; `SENTRY_DSN`). Todo evento se limpia antes de salir: sin emails, documentos, nombres ni contenidos de formularios (`src/core/observability/scrub.ts`). Las tareas que quedan `dead` también llegan al registro. Las alertas son los avisos por email del propio Sentry.
- **Salud:** `/api/health` responde mal si la base no contesta, si hay migraciones pendientes o si el worker no dio señales en 5 minutos. El monitor externo que lo consulta se elige más adelante (decisión D10).
