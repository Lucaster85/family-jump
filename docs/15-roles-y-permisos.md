# Roles y permisos

> Revisión del 2026-11-14 a pedido del usuario, tomando como referencia cómo lo resuelve **conmomet** (otro sistema propio). Estado: propuesta de Claude, **confirmada por el usuario el 2026-11-14** en lo central (un rol por persona más permisos extra que solo suman y no vencen, con jerarquía). Reemplaza lo que decía `09`, sección 4.2. Cómo se construye: `etapas/etapa-0-base.md`, pasos P10, P14 y P15.

## 1. Cómo lo hace conmomet y qué aprendimos

| En conmomet | Qué nos llevamos |
|---|---|
| Cada usuario tiene **un rol**; cada rol tiene permisos | Se mantiene: un rol dice "qué es" la persona |
| **Permisos por usuario** además del rol; se suman a los del rol (no hay forma de quitar) | Se mantiene, con tres resguardos (sección 4) |
| Los permisos son filas en la base y cada permiso nuevo es una migración (ya hay más de 25) | **Se cambia:** el catálogo de permisos vive en el código |
| Permisos por recurso y operación (`recurso_read`, `_write`, `_update`, `_delete`) | **Se cambia:** permisos por tarea del negocio, menos y más claros |
| El rol tiene `key` inmutable y `name` editable. Se agregó después de que el seed duplicara en producción un rol renombrado | Se adopta desde el día uno |
| El rol tiene `level` (1 a 100): nadie asigna ni edita roles de nivel igual o superior al suyo. Se agregó para frenar la escalada de privilegios | Se adopta desde el día uno |
| Roles de sistema protegidos (`is_system`) | Se adopta |

## 2. Qué es distinto en Family Jump

- **Los clientes no tienen rol.** El portal autoriza por pertenencia (cada uno ve lo suyo). Roles y permisos son solo para el personal.
- **El superadmin no es un rol del cliente.** Es de plataforma: no aparece en la pantalla de roles ni lo puede asignar nadie del cliente.
- **Tablets compartidas con PIN:** muchas acciones sensibles se resuelven con una **autorización en el momento** (sección 6), que no existe en conmomet.
- **Simplicidad como requisito:** la pantalla de permisos tiene que entenderla el dueño del local sin ayuda.

## 3. Modelo propuesto

| Tabla | Qué es | Campos clave |
|---|---|---|
| `roles` | Roles del personal | `key` (inmutable), `name` (editable), descripción, `level` (1 a 100), `is_system` |
| `role_permissions` | Permisos de cada rol | `role_id`, `permission` (código del catálogo), `value` (para permisos con tope, por ejemplo el porcentaje máximo de descuento) |
| `staff_members` | Personal | suma `role_id`: **un rol por persona** |
| `staff_permission_grants` (permisos extra) | Permisos puntuales de una persona, además de su rol | `staff_member_id`, `permission`, `value`, motivo, `granted_by` |
| `staff_member_locations` | En qué sedes trabaja cada persona | `staff_member_id`, `location_id`. Hoy hay una sola sede |
| `enrolled_devices` (dispositivos enrolados) | Tablets y PC autorizadas para operar con PIN (ver `14`, sección 2.3) | `location_id`, nombre, credencial (hash), enrolado por, último uso, revocado |

**Permiso efectivo de una persona = permisos de su rol + sus permisos extra.** En los permisos con tope, vale el mayor.

Cambio respecto de `09`: antes una persona podía tener **varios roles** (`staff_roles`). Con permisos extra, varios roles pasan a ser una segunda forma de hacer lo mismo, y dos formas confunden. Se propone **un rol + extras**, que además es lo que el usuario ya conoce de conmomet y deja la jerarquía sin ambigüedad.

## 4. ¿Hacen falta los permisos por usuario?

**Sí, como excepción barata.** En un local chico siempre hay alguien de confianza que hace una cosa más que el resto ("María es de recepción, pero puede autorizar descuentos"; "Juan es mozo, pero cierra la caja los domingos"). Sin extras, eso obliga a crear un rol para una sola persona, y la lista de roles se llena de variantes.

El riesgo es que, con el tiempo, nadie sepa quién puede hacer qué. Tres resguardos:

1. **Solo suman, nunca quitan.** No hay "denegar": si a alguien hay que sacarle algo, se le cambia el rol. Así el cálculo es una unión simple, igual que en conmomet.
2. **Se ven.** La ficha de la persona muestra sus extras aparte del rol, y hay una pantalla **"quién puede hacer esto"** por cada permiso.
3. **Respetan la jerarquía y quedan auditados.** Nadie puede dar un permiso que no tiene, ni a alguien de nivel igual o superior. Cada alta y baja queda en la auditoría, con motivo.

Costo: una tabla y una unión en el cálculo. Entra en la tarea de roles de la etapa 0.

## 5. Jerarquía

- Cada rol tiene un nivel. Una persona solo puede **crear, editar o asignar** roles de nivel **menor** al suyo, y solo puede gestionar personas de nivel menor.
- Los roles de sistema (`is_system`) no se pueden borrar ni cambiar de nivel; sí se les puede cambiar el nombre.
- El código y los datos iniciales buscan los roles por `key`, nunca por nombre.

## 6. Autorización en el momento

Para acciones sensibles que el operador no puede hacer solo (anular una venta, un descuento por encima de su tope, una devolución, una cortesía):

1. El operador inicia la acción en su dispositivo.
2. El sistema pide que **alguien con el permiso de autorizar** ingrese su PIN ahí mismo.
3. La auditoría guarda **quién operó y quién autorizó**, con el motivo.

Esto cubre la mayoría de las excepciones del día a día sin tocar los permisos de nadie, y deja los permisos extra para lo que es permanente.

**PIN en el momento** (decidido el 2026-11-14): en un puesto del local, algunas acciones **siempre piden el PIN**, aunque ya haya alguien operando (por ejemplo, abrir una caja). La acción queda a nombre de quien ingresó su PIN, que tiene que tener el permiso. Usa el mismo mecanismo que la autorización en el momento.

## 7. Catálogo de permisos

**Definido en el código**, tipado, con nombre y descripción en español y agrupado por módulo. Agregar un permiso no requiere migración.

- Cada permiso declara **qué roles de sistema lo reciben por defecto**. Al desplegar una versión con permisos nuevos, se asignan una sola vez; si el cliente después lo saca, no vuelve a aparecer.
- Los permisos de un **módulo apagado** no se muestran.
- **Por tarea, no por tabla.** Se apunta a unos 35 a 45 permisos para todo el sistema, no cuatro por cada pantalla.

Lista tentativa de la entrega 1 (se cierra al planificar la etapa 0):

| Grupo | Permisos |
|---|---|
| Reservas | ver · crear y modificar · cancelar y reprogramar · bloquear franjas y cambiar aforo |
| Check-in | hacer check-in · tomar firmas en la tablet |
| Clientes | ver · editar · fusionar duplicados · aprobar vínculo de cuenta por DNI · importar |
| Ventas y caja | cobrar · abrir y cerrar caja · retiros y gastos de caja · **cobrar sin comprobante fiscal** · facturar un comprobante interno |
| Descuentos y anulaciones | aplicar descuento (con **tope**) · autorizar descuento por encima del tope · anular venta · devolver un pago · registrar cortesía |
| Reportes | ver reportes operativos · ver reportes de dinero · **ver lo cobrado sin factura** |
| Catálogo y precios | productos · precios y promociones · gift cards |
| Eventos | gestionar cumpleaños y eventos · cerrar y validar un evento |
| Web | editar contenido · publicar |
| Legales | editar textos de consentimiento · publicar una versión |
| Incidentes | registrar · ver |
| Administración | personal y roles · dispositivos enrolados · configuración del negocio · auditoría |

**Cerrados por etapa** (el catálogo vive en `src/core/auth/permissions.ts`):

| Etapa | Permisos | Dónde |
|---|---|---|
| 0 | `staff.manage`, `devices.manage`, `settings.manage`, `audit.view` | `etapas/etapa-0-base.md`, D7 |
| 1 | `web.manage`, `media.manage`, `faq.manage` (módulo `cms`) | `etapas/etapa-1-web-y-cms.md`, W7 |
| 2 | `customers.view`, `customers.edit`, `customers.link_approve` (con PIN; admin, encargado y recepción), `customers.merge` (sin PIN; admin y encargado), `consents.collect` (con PIN, módulo `consents`; admin, encargado y recepción), `legal.edit` y `legal.publish` (sin PIN, módulo `consents`; admin). Aprobados el 2026-12-02 | `etapas/etapa-2-clientes-y-consentimientos.md`, K2 y sección 3.1 |
| 3 | `catalog.manage` (productos, categorías, unidades de negocio, variantes, combos, paquetes y precios) y `promotions.manage` (promociones), los dos sin PIN y solo para el admin por defecto. Aprobados el 2026-12-05 | `etapas/etapa-3-catalogo-precios-y-promociones.md`, R3 y sección 3.1 |
| 4 | `bookings.setup` (zonas y reglas de aforo; sin PIN; admin), `bookings.capacity` (bloquear franjas y cerrar un día con reservas; con PIN; admin y encargado), `bookings.view`, `bookings.create` y `bookings.cancel` (con PIN; admin, encargado y recepción), `bookings.discount` (**primer permiso con tope**: admin 100 %, encargado 30 %, recepción 10 %; por encima, autoriza con su PIN alguien con tope mayor), todos del módulo `bookings`, y `catalog.web_pause` (pausa rápida de la venta web; siempre pide el PIN; admin y encargado). Aprobados el 2026-12-05 | `etapas/etapa-4-reservas-y-aforo.md`, A21 y sección 3.1 |

"Tomar firmas en la tablet" quedó en el grupo **Clientes** (`consents.collect`) porque la firma en la tablet se adelantó a la etapa 2, desde la ficha del cliente; "importar" clientes llega con la migración de Neftis (bloque H).

## 8. Roles iniciales (editables, salvo los de sistema)

| Rol | `key` | Nivel | Sistema | Para qué |
|---|---|---|---|---|
| Admin (dueño) | `admin` | 90 | Sí | Todo lo del negocio |
| Encargado | `manager` | 70 | Sí | Opera, autoriza y ve los reportes del turno |
| Recepción | `reception` | 30 | No | Reservas, check-in y cobro del salto |
| Editor de contenidos | `content_editor` | 30 | No | Web y medios |
| Caja de gastronomía (entrega 2) | `cashier` | 30 | No | Cobro de mesas |
| Mozo (entrega 2) | `waiter` | 20 | No | Mesas y pedidos |
| Cocina y barra (entrega 2) | `kitchen` | 10 | No | Solo sus comandas |

En este negocio la recepción también cobra, por eso no hay un rol "caja" separado en la entrega 1.

## 9. Reglas de implementación

- **Una sola función** (`authorize`) resuelve permiso, módulo y sede; se usa en todas las acciones del servidor (ver `14`, sección 3).
- El **menú se arma** con los mismos permisos, pero ocultar una opción nunca reemplaza el control en el servidor.
- Los permisos efectivos se calculan al iniciar la sesión del operador y se **recalculan cuando cambian** su rol o sus extras.
- Pruebas automáticas: escalada de privilegios (asignar un rol superior, darse un permiso que no se tiene), permiso extra quitado, módulo apagado.

## 10. Confirmado y pendiente

**Confirmado por el usuario (2026-11-14):**
1. **Un rol por persona + permisos extra** (como conmomet), en lugar de varios roles por persona.
2. **Extras que solo suman**, sin denegar.

3. **Los permisos extra no vencen** (2026-11-14): valen hasta que alguien con jerarquía suficiente los quita. No hay permisos temporales.

**Punto de partida, no bloquea:** los roles iniciales y sus niveles de la sección 8 se cargan tal cual al instalar (propuesta de Claude). Son editables desde el admin, salvo los de sistema.

**A futuro:** la gestión de personal (`16`) suma permisos propios (fichadas, sueldos) y personas cargadas que no usan el sistema interno.
