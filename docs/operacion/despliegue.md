# Despliegue

Instructivo para nosotros. Sigue `docs/02-arquitectura.md`, sección 7.2.

## Cómo está armado

- **Una sola imagen** de Docker (`Dockerfile`) para los servicios `web` y `worker` y para todos los clientes. Nada propio de un cliente se fija al construirla: todo va en variables de entorno.
- **Dos ambientes**, en dos servidores de Railway:
  - **test**: Railway conectado a la rama `develop`, construye desde el mismo `Dockerfile` y **espera a que `ci.yml` termine bien** (opción "Wait for CI").
  - **producción**: usa la imagen que publica GitHub Actions desde `main`. **El despliegue es manual.**
- Cada servicio usa el mismo código con un comando de arranque distinto:
  - `web`: `sh docker-entrypoint.sh web` (corre las migraciones pendientes y después levanta el servidor). Control de salud: `/api/health`.
  - `worker`: `sh docker-entrypoint.sh worker` (espera a que el esquema esté al día y arranca).

## Variables de entorno

Las de `docs/etapas/etapa-0-base.md`, sección 7. Se cargan en cada servicio de Railway; nunca en el repositorio.

- `/api/health` responde mal también si el **worker** no dio señales en 5 minutos: al desplegar, verificar que el servicio `worker` esté arriba.
- Hasta el paso P19, `DATABASE_URL` y `MIGRATION_DATABASE_URL` pueden apuntar al mismo usuario de base.
- **Ambiente de test:** `APP_ENV=test` hace que toda la app pida usuario y contraseña (`TEST_ACCESS_USER`, `TEST_ACCESS_PASSWORD`) y responda con la cabecera que impide indexar. `/api/health` queda **sin contraseña** para que Railway pueda consultar la salud; no devuelve datos. Si las credenciales no están definidas, nadie entra.

## GitHub (una sola vez)

En el repositorio, en *Settings → Secrets and variables → Actions*: `DOCKERHUB_USERNAME` y `DOCKERHUB_TOKEN`. El flujo `docker-deploy.yml` publica `latest` y la etiqueta con el identificador del commit.

## Desplegar a test

1. Subir `develop` (`git push origin develop`).
2. Esperar que `ci.yml` termine bien; Railway construye y despliega solo.
3. Si hay tablas nuevas y la app de test usa su propio usuario de base, repetir el paso del usuario de la app (paso 6 de producción).
4. Entrar con el usuario de acceso y verificar `/api/health`.

## Desplegar a producción

1. Probar en test.
2. Pasar `develop` a `main` con `/release` (decide la versión y crea la etiqueta) y subir `main` y la etiqueta.
3. Esperar que `ci.yml` termine bien en `main` y que `docker-deploy.yml` publique la imagen.
4. **Si hay migraciones nuevas, hacer antes una copia de la base**: correr a mano el flujo *Copia diaria de la base* en GitHub (*Actions → Run workflow*) y esperar a que termine bien (ver `backups.md`). Las migraciones deben ser compatibles hacia atrás: la versión anterior de la app tiene que seguir andando con el esquema nuevo.
5. En Railway, apuntar el servicio `web` y el servicio `worker` a la imagen nueva (por etiqueta del commit) y desplegar. El servicio `web` aplica las migraciones al arrancar.
6. **Si las migraciones crean tablas nuevas y la app usa su propio usuario de base** (el del alta de instancia), volver a correr el paso del usuario de la app: `npm run instance:setup -- --location "<la misma sede>" --app-user <usuario> --app-password "<clave>"` con el dueño del esquema (`MIGRATION_DATABASE_URL`). Se puede repetir sin daño. Sin esto, la app no puede leer ni escribir las tablas nuevas (los permisos se dan tabla por tabla; ver `etapas/etapa-2-revision-de-seguridad.md`, riesgo 1). La etapa 2 crea siete tablas; la 3, diez; la 4, quince. Para la reserva web está además `PAYMENT_PROVIDER` (ver `alta-de-instancia.md`): en producción queda en `none` hasta la etapa 5.
7. Verificar `/api/health` y hacer un recorrido corto.

## Volver a la imagen anterior

1. En Railway, apuntar `web` y `worker` a la etiqueta del commit anterior (las etiquetas quedan en Docker Hub) y desplegar.
2. Si la versión nueva aplicó migraciones, la anterior debe funcionar con ese esquema (por la regla de compatibilidad hacia atrás). **No se deshacen migraciones**: un error de esquema se corrige con una migración nueva.
3. Si hizo falta, restaurar la copia de la base tomada en el paso 4.
