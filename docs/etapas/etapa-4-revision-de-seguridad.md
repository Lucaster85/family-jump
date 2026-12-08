# Etapa 4: revisión de seguridad (cierre, RS13)

> Hecha el 2026-12-08 sobre todo el código nuevo de la etapa 4 (zonas, franjas y bloqueos, el motor de aforo, las ventas como libro contable, el tablero, la carga en recepción, los descuentos, la reserva web, "Mis reservas", cancelar y reprogramar, los avisos y el cierre de un día), con el foco del plan (`etapa-4-reservas-y-aforo.md`, RS13) y de `14`, secciones 2.1, 3, 4, 5 y 9. Se leyó el código y se probaron los puntos dudosos con pruebas automáticas. Como en las etapas anteriores, el comando `/security-review` no se corrió (el repositorio no tiene `origin`); se hizo a mano.

## Hallazgos corregidos (cada uno deja su prueba)

| # | Hallazgo | Riesgo | Corrección y prueba |
|---|---|---|---|
| S1 | Guardar o levantar un bloqueo exigía el permiso pero no que la sede fuera de quien opera, y la pantalla listaba todas | Con más de una sede, un encargado podía cerrar turnos de otra | La sede se autoriza en las dos acciones (al levantar, se deshace si no es propia) y la pantalla muestra solo las sedes propias. `bookings-closing.test.ts` ("un bloqueo de otra sede…") |
| S2 | Las acciones de reservas para clientes no declaraban el módulo (`14`, 3: módulo apagado = acciones bloqueadas) | Con `bookings` apagado, un pedido armado a mano seguía funcionando sobre reservas existentes | Todas declaran `module: "bookings"` y `/reservar/listo/[code]` no existe con el módulo apagado. Prueba estructural en `tests/structure/bookings.test.ts` |
| S3 | "Reintentar el pago" no tenía límite propio | Pedir el checkout al proveedor sin tope | 20 por hora y por origen |

Además, encontrado por la prueba de "todas las pantallas sin desborde": un nombre de producto largo ensanchaba la grilla de la carga en recepción a 360 px (corregido, también en la reserva web).

## Revisado y sin hallazgos

- **Aforo y concurrencia.** `time_slots.occupied` y las asignaciones solo se escriben en `src/core/bookings/capacity.ts` (prueba estructural). Las franjas se bloquean siempre en el mismo orden y se vuelven a leer **con bloqueo** (el error encontrado en RS4 tiene su prueba de 20 reservas en paralelo). Reprogramar bloquea juntas las franjas viejas y nuevas; dos reprogramaciones cruzadas no se traban (probado). Las retenidas vencidas no cuentan y la tarea las libera.
- **Pertenencia.** Cada consulta y acción del portal, la pantalla final, el pago simulado y el cambio de día buscan la reserva **del cliente de la sesión**; un código ajeno responde "No encontramos esa reserva" (probado). El código de una reserva no da acceso por sí solo.
- **Datos públicos.** La disponibilidad de la web devuelve colores, "Quedan N" solo con 10 o menos, "Completo" o "No disponible": ni capacidad, ni reservas, ni nombres. Los precios son los del cálculo.
- **Abuso.** Límite por IP en las consultas públicas; retener exige cuenta, datos completos, captcha, 5 intentos por hora por cliente y 10 por IP, tope de personas y de retenciones por cliente. En producción sin captcha la reserva online no se ofrece.
- **Precio y descuentos en el servidor.** Todo sale de `quoteCart` y `applyManualDiscounts`; el navegador no manda precios. El tope por rol y la autorización con PIN (atada a la acción y a los datos) se probaron en RS7. Reprogramar conserva los descuentos y quién los autorizó.
- **Pago.** `PAYMENT_PROVIDER=fake` no arranca con `APP_ENV=production` (validación del entorno). `handlePaymentUpdate` consulta al proveedor antes de actuar, compara el importe y se procesa una sola vez; un pago tardío sin lugar queda a devolver.
- **Permiso y módulo.** Toda acción es `defineAction` (prueba estructural). Las del personal llevan su permiso (con módulo `bookings`) y las que leen o cambian una reserva filtran por las sedes de quien opera. Pasar o cancelar en bloque pide además `bookings.cancel`. Las tareas no hacen nada con el módulo apagado.
- **Datos sensibles.** El tablero, la web y los avisos no muestran notas internas ni datos de salud. El motivo de cancelación y el del cierre **los ve el cliente**, y la pantalla lo avisa donde se escriben.
- **WhatsApp.** El enlace lo arma el servidor con el teléfono de la ficha; no viaja ningún dato en la dirección de la pantalla; se abre con `noopener`. Queda registrado quién lo abrió.
- **Emails.** Solo al responsable de la reserva; los datos que escribió una persona se escapan (probado); el trabajo borra el contenido al enviarse; la tarea del recordatorio solo guarda identificadores.
- **Libro de ventas.** `sales`, `sale_items`, `sale_discounts` y `payments` en `APPEND_ONLY_TABLES` (el usuario de la app solo lee y agrega); ningún `UPDATE` ni `DELETE` en el código (prueba estructural); toda corrección es una nota de crédito, y una venta no puede acreditarse dos veces (índice único). `bookings`, `booking_items` y `payment_intents` en `NO_DELETE_TABLES`.
- **Fusión de fichas.** Las reservas y los participantes pasan a la ficha que queda; las ventas no se mueven (decidido en el plan).

## Riesgos aceptados o pendientes

1. **El usuario de base de la app no ve las tablas nuevas hasta repetir** `npm run instance:setup` con `--app-user` después del despliegue (viene de la etapa 0).
2. **Zonas y reglas de aforo** (`bookings.setup`, admin) no filtran por sede, como el resto de la configuración del negocio.
3. **Sin Turnstile configurado no hay captcha:** la reserva online solo se ofrece fuera de producción hasta cargar las claves.
4. **Avisos por email:** sin proveedor contratado quedan registrados como no enviados.
5. **Cambios simultáneos sobre la misma reserva** (dos personas a la vez): el segundo puede recibir un error genérico en lugar de un mensaje claro; no queda nada a medias (índice único y transacción).
6. **La reserva web usa la primera sede activa por nombre** (una sola sede en esta etapa).
