# Etapa 0: revisión de seguridad (cierre, P20)

> Hecha el 2026-11-28 sobre todo el código de la etapa 0, con el foco que pide el plan: ingreso y sesiones, PIN y dispositivos, jerarquía de roles, subida de archivos, enlaces firmados y límites de pedidos. Se leyó el código y se probaron los puntos dudosos con pruebas automáticas. El comando `/security-review` no se pudo correr porque necesita un remoto de git (`origin`), que este repositorio todavía no tiene; se hizo a mano.

## Hallazgos corregidos (cada uno deja su prueba)

| # | Hallazgo | Riesgo | Corrección y prueba |
|---|---|---|---|
| S1 | El límite de pedidos por IP tomaba la **primera** dirección de `x-forwarded-for`, que manda el cliente | Quien inventa el encabezado se escapa de los límites por IP (alta de cuentas, ingreso) | Se toma la **última**, que agrega el proxy. `src/core/client-ip.test.ts` y `tests/integration/customer-auth.test.ts` |
| S2 | Los pedidos de códigos por email (recuperación y reenvío) solo se limitaban por email | Usar la app para mandarle correo a muchas personas desde una IP | Límite por IP (20 por hora) además del de email. `customer-auth.test.ts` |
| S3 | Una planilla de Excel es un zip: una "bomba de compresión" chica podía ocupar gigas al abrirse y tumbar el worker | Caída del servicio | Se lee el directorio del zip y se rechaza lo que declare más de 100 MB descomprimidos, antes de abrirlo. `src/core/imports/table.test.ts` |
| S4 | Alguien podía registrarse con el email de otra persona (sin verificarlo) y **bloquearle el ingreso con Google**: la librería no enlaza Google a una cuenta sin verificar | Impedir que una persona entre (no toma la cuenta: se probó que la contraseña del intruso no sirve) | Tarea `users.cleanup_unverified` borra cada 15 minutos las cuentas sin verificar de más de una hora. `google-auth.test.ts` |
| S5 | El tamaño máximo de una acción del servidor (1 MB) era menor al de los archivos que se aceptan (10 MB) | Importaciones e imágenes grandes fallaban sin explicación | `serverActions.bodySizeLimit` en 11 MB |
| S6 | Desde P4, una regla de lint de `src/core` quedaba pisada por otra posterior (los bloques de ESLint no se suman) | Que `src/core` importara Next o React sin que nada avisara | Los dos conjuntos de reglas van en un solo bloque, y una prueba estructural (`tests/structure/core-boundaries.test.ts`) lo verifica por su cuenta |

## Revisado y sin hallazgos

- **Ingreso y sesiones.** Mensaje único ante credenciales malas (también con una cuenta de cliente o inactiva); igualación de tiempos con un hash falso; credenciales de sesión al azar (32 bytes), solo su hash en la base; cookie `httpOnly`, `secure` fuera de local y `SameSite=Lax`; sesión nueva en cada ingreso; vencimiento a las 12 horas y a los 30 minutos sin uso; cambio de contraseña corta las demás sesiones; el estado intermedio del ingreso va firmado y vence a los 10 minutos.
- **Segundo factor.** Secreto cifrado (AES-256-GCM) con la clave de la instancia; códigos que no se reutilizan; códigos de respaldo con hash y de un solo uso; límite de intentos por persona. Reinicio solo por alguien de nivel mayor y auditado; el del superadmin, solo por script.
- **PIN y puestos.** El PIN solo sirve en un dispositivo enrolado y vigente; hash con scrypt; sin PIN obvios; bloqueo por persona (5 intentos, 15 minutos) y por puesto; ninguna acción de administración admite PIN (D4); revocar un puesto corta sus sesiones; la credencial del puesto no se puede leer desde el navegador.
- **Aprobaciones (PIN en el momento).** De un solo uso, 2 minutos, atadas a la acción, a los datos (forma canónica) y al puesto; el permiso que se exige sale del servidor; un uso simultáneo solo pasa una vez.
- **Jerarquía de roles.** Solo roles y personas de nivel menor al propio; nadie da lo que no tiene ni se cambia su propio rol; los roles de sistema son inmutables; no se deja al negocio sin admin. Probado el camino de escalada de privilegios.
- **Autorización.** Toda acción pasa por `defineAction` (lo verifica una prueba estructural) y toda pantalla del sistema interno vuelve a validar el permiso: la cookie que mira el proxy no alcanza. Las rutas de `api/` son una lista permitida. Los lookups piden sesión y devuelven solo identificador y nombre.
- **Archivos.** Tipo validado por contenido (se rechazan SVG, GIF, TIFF, PDF y disfraces), 10 MB, límite de píxeles, metadatos descartados, claves generadas por el sistema, espacio privado solo con enlace firmado de 5 minutos (se genera después de `authorize`).
- **Inyección y XSS.** Consultas siempre con parámetros; los nombres de tabla del script de alta pasan por una lista de caracteres; política de contenido con `nonce` por pedido; los colores de marca se validan antes de ir a un `<style>`; la ayuda se dibuja sin HTML en crudo; los emails escapan lo que escribió una persona.
- **Datos personales.** El registro de errores limpia emails, documentos, nombres y contenidos de formularios (`scrub.ts`); la auditoría nunca guarda contraseñas, PIN, claves ni códigos; la contraseña temporal se muestra una vez y no se guarda en ningún registro.

## Riesgos aceptados o pendientes (a confirmar con el usuario)

1. **Las cuentas de personal comparten la tabla `users` con las de clientes.** Las rutas de ingreso de clientes (`/ingresar`, recuperar contraseña por email) aceptan también el usuario de una persona del personal. No da acceso interno (el sistema interno solo mira su propia sesión y exige el segundo factor al admin), pero alguien con acceso al email de un usuario del personal podría reiniciar su contraseña por ese camino cuando haya servicio de email. Se resuelve más adelante, cuando se contrate el email, impidiendo esas rutas para usuarios del personal.
2. **El registro de errores del navegador no está.** Sentry funciona en el servidor y en el worker. Sumarlo en el navegador exige pasar el DSN al cliente sin `NEXT_PUBLIC_*` por cliente (la imagen es una sola) y abrir la política de contenido a su dirección: queda como mejora.
3. **El logo no se recorta** (sube, se valida y se re-codifica en tres anchos, pero no hay recorte).
4. **El dispositivo se bloquea por 15 intentos fallidos seguidos**, no "en una ventana de 15 minutos" exacta: el contador se reinicia con un PIN correcto.
5. **Cache Components quedó apagado** porque la política de contenido con `nonce` exige que toda página se genere en cada pedido.
