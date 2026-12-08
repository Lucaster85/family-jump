# Alta de una instancia nueva (un cliente nuevo)

Instructivo para nosotros. **Una instalación por cliente**: su base, su dominio, su web, sus secretos. El código es el mismo para todos (una sola imagen); lo que cambia va en variables y en la base.

Resumen: se arma la infraestructura a mano (Railway, R2, Google, GitHub, DNS), se corre `npm run instance:setup` una vez, se despliega y el superadmin entra con las credenciales de las variables.

## 1. Infraestructura (a mano)

1. **Proyecto de Railway** para el cliente, con:
   - Un servicio **MySQL 8** (anotar su conexión).
   - Un servicio **`web`**: imagen de Docker de `main` (ver `despliegue.md`), comando de arranque `sh docker-entrypoint.sh web`, control de salud `/api/health`.
   - Un servicio **`worker`**: la **misma imagen**, comando de arranque `sh docker-entrypoint.sh worker`.
2. **Dos espacios en R2** (Cloudflare): uno **público** (medios de la web y logo; con su dirección pública) y uno **privado** (firmas, PDF, importaciones, adjuntos y copias de seguridad). Un par de claves de acceso solo para este cliente.
3. **Credenciales de Google** (ingreso de clientes): en Google Cloud, un cliente OAuth con las **direcciones de retorno** `https://<dominio>/api/auth/callback/google`. Anotar `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
4. **Secretos del backup en GitHub:** crear el **ambiente** del cliente (*Settings → Environments*) con `BACKUP_DB_HOST`, `BACKUP_DB_PORT`, `BACKUP_DB_USER`, `BACKUP_DB_PASSWORD`, `BACKUP_DB_NAME`, `BACKUP_ENCRYPTION_KEY`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_PRIVATE_BUCKET`, y sumar el ambiente a `matrix.environment` en `daily-backup.yml` y `restore-test.yml` (ver `backups.md`).
5. **DNS:** apuntar el dominio del cliente al servicio `web` de Railway.
6. **Email (cuando exista el servicio):** el dominio verificado en el proveedor y las variables `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` y `EMAIL_FROM`. Mientras tanto queda `EMAIL_PROVIDER=none` y en producción solo se ofrece el ingreso con Google (D14).
7. **Pago de la reserva web (etapa 4):** `PAYMENT_PROVIDER=none` (la reserva online no se ofrece y la web lleva a reservar por WhatsApp o en el local). `fake` es un pago **simulado**, solo para los ambientes `local` y `test`: con `APP_ENV=production` la app no arranca. Mercado Pago llega en la etapa 5. En producción, la reserva online además exige la protección contra robots (`TURNSTILE_SECRET_KEY` y la clave pública en Plataforma).

## 2. Variables del servicio `web` y del `worker`

Las dos reciben las mismas. La lista completa está en `docs/etapas/etapa-0-base.md`, sección 7. Las propias de cada cliente:

| Variable | Valor |
|---|---|
| `APP_ENV` | `production` |
| `APP_URL` | `https://<dominio del cliente>` |
| `DATABASE_URL` | Conexión de la app. Después de correr el script, la del **usuario de la app** (sin permiso para modificar ni borrar `audit_log`) |
| `MIGRATION_DATABASE_URL` | Conexión del **dueño del esquema**: la usa el script y las migraciones al desplegar |
| `BETTER_AUTH_SECRET`, `STAFF_SESSION_SECRET` | Claves propias de la instancia: **las genera el script** (paso 3) |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` | Credenciales con las que se crea el superadmin al arrancar (la contraseña, de al menos 10 caracteres) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Del paso 1.3 |
| `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PUBLIC_BASE_URL`, `R2_PRIVATE_BUCKET` | Del paso 1.2 |
| `SENTRY_DSN` | Del proyecto de Sentry del cliente |

**Nada de esto va al repositorio ni se fija al construir la imagen.**

## 3. Correr el script (una vez, desde nuestra computadora)

Con las variables cargadas en un `.env` local (o exportadas) **apuntando a la base nueva** y vacía:

```bash
npm run instance:setup -- --location "Sede Centro" --business "Nombre del Negocio" \
  --modules bookings,cms --app-user app_<cliente> --app-password "<clave larga>"
```

El script, en orden:

1. **Comprueba las variables** (falla con la lista de las que faltan).
2. **Genera las claves propias** (`BETTER_AUTH_SECRET` y `STAFF_SESSION_SECRET`) **si faltan** y las muestra **una sola vez**: cargarlas en Railway y guardarlas en el gestor de contraseñas. Nunca las escribe en el repositorio.
3. **Corre las migraciones** con el usuario dueño del esquema (esto también carga los siete roles iniciales).
4. **Crea el usuario de base de la app** con sus permisos (D6): puede leer, agregar, modificar y borrar, **pero no modificar ni borrar las tablas de dinero y de auditoría** (`audit_log` y, desde la etapa 4, el libro de ventas y los cobros: `sales`, `sale_items`, `sale_discounts` y `payments`; el dinero se registra como en un sistema contable y se corrige con notas de crédito). Cada etapa que suma una tabla de dinero la agrega a `APPEND_ONLY_TABLES` en `src/core/instance/setup.ts`. Las tablas de **evidencia** (versiones de textos legales, firmas, a quiénes cubren y opt-in de marketing) y el **historial de precios** de los productos (`product_price_history`, etapa 3), igual que las reservas y sus intentos de pago (`bookings`, `booking_items` y `payment_intents`, etapa 4), se pueden **modificar pero no borrar**: están en `NO_DELETE_TABLES` del mismo archivo (etapa 2, K15; etapa 3, R11).
5. **No crea el superadmin:** lo crea la app al arrancar, con `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`, solo si todavía no existe ninguno.
6. **Carga los datos iniciales:** la sede con el nombre indicado (solo si todavía no hay una), el nombre del negocio, los módulos prendidos y los permisos por defecto de cada rol.

**Se puede correr de nuevo sin duplicar nada** (por ejemplo, para sumar un módulo): no crea otra sede, no repite roles ni permisos, y las claves ya definidas no se vuelven a generar.

Después de correrlo, cambiar `DATABASE_URL` por la del **usuario de la app**.

## 4. Desplegar y primer ingreso

1. Desplegar `web` y `worker` (el `web` aplica las migraciones pendientes al arrancar). Verificar `/api/health`.
2. Entrar a `https://<dominio>/admin/ingresar` con `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`. El primer ingreso **obliga a cambiar la contraseña** y a **configurar el segundo factor** (con códigos de respaldo). A partir de ahí las variables ya no sirven para entrar: cambiarlas no cambia la contraseña.
3. En **Más → Personal**, crear al **administrador del cliente** con el rol Admin, su sede y su email. Se muestra una **contraseña temporal**, una sola vez: dársela en mano. Esa persona entra, la cambia, configura su segundo factor y ya opera.
4. Cargar los horarios, los feriados y los datos del negocio desde **Configuración**, y enrolar los puestos del local desde **Dispositivos**.

## Lista de control

- [ ] Proyecto de Railway con MySQL, `web` y `worker`.
- [ ] R2 público y privado, con sus claves.
- [ ] Google con las direcciones de retorno.
- [ ] Ambiente de GitHub con los secretos del backup y sumado a los dos flujos.
- [ ] DNS.
- [ ] `npm run instance:setup` corrido; claves cargadas en Railway y guardadas.
- [ ] `DATABASE_URL` cambiada a la del usuario de la app.
- [ ] `/api/health` en verde.
- [ ] El superadmin entró, cambió la contraseña y configuró su segundo factor.
- [ ] Admin del cliente creado.
