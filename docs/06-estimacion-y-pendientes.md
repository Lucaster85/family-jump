# Estimación, orden y pendientes

## 0. Objetivo de esta primera iteración (decidido por el usuario)

Armar, dentro de lo posible, un **plan completo** con:
1. la **definición de los modelos** (modelo de datos),
2. las **etapas de implementación**,
3. y, en base a eso, una **estimación de tiempo**.

La estimación tiene que contemplar **tres componentes**:
- el tiempo de las **iteraciones de planificación** (usuario + Claude),
- el tiempo de las **ejecuciones**, que hace **Claude Sonnet**,
- el tiempo de las **pruebas** que se van haciendo a medida que se avanza.

Entregables: `09-modelo-de-datos.md` y `10-plan-por-etapas.md` (etapas, tareas con tamaño, hitos y **la estimación**, sección 5). Las tablas de la sección 1 de este documento quedan como antecedente: la estimación vigente es la de `10`.

### Método de estimación (propuesta de Claude, a confirmar)

**Unidad de trabajo: el ciclo.** Cada tarea pasa por uno o más ciclos de *planificar → ejecutar (Sonnet) → probar → corregir*.

**Tamaños de tarea y horas por componente.** Son **hipótesis iniciales**, a calibrar con datos reales:

| Tamaño | Ejemplo | Planificación (usuario + Claude) | Ejecución (Sonnet) | Pruebas y correcciones (usuario) |
|---|---|---|---|---|
| S | ABM simple (proveedores, sectores) | 0,5 h | 0,5–1 h | 0,5–1 h |
| M | Pantalla con lógica (descuentos en la reserva) | 1 h | 1–3 h | 1–2 h |
| L | Flujo completo (checkout con Mercado Pago y webhooks) | 2–3 h | 3–6 h | 3–5 h |
| XL | Pieza crítica (disponibilidad y aforo, CMS, comandas, ARCA) | 4–6 h | 6–12 h | 6–10 h |

**Del esfuerzo al calendario:**
- El cuello de botella es el **tiempo del usuario** (planificar, revisar, probar), no la ejecución de Sonnet. La ejecución corre sola y, si se trabajan tareas independientes en paralelo, se solapa.
- Calendario de una etapa ≈ (horas del usuario en planificación + pruebas) ÷ horas disponibles por día + ejecuciones que haya que esperar + **esperas externas** (homologación de ARCA, aprobación de Meta, credenciales de Mercado Pago, respuestas del cliente) + **margen del 20–30 %** para imprevistos.
- Las **pruebas con el cliente** (validación en el ambiente de test) se cuentan aparte: suman calendario aunque no sumen horas nuestras.

**Calibración:** medir los tiempos reales de la primera etapa (la base del sistema) y recalcular el resto con esos datos.

**Datos para calcular:** el usuario dedica **unas 30 h por semana** (decidido el 2026-11-14). La forma de trabajo también quedó decidida (una ejecución de código por vez, con planificación en paralelo). Falta saber cuánto tarda el cliente en validar cada hito. La estimación con estos datos está en `10`, sección 5.2.

## 1. Estimación gruesa (primera pasada, a reemplazar con el método de la sección 0)

Supuestos: Claude escribe el código; el usuario revisa, decide y prueba unas 2–4 horas por día. El cuello de botella no es escribir código sino **decisiones, pruebas con hardware real, homologación con ARCA, credenciales de Mercado Pago y Meta, y pruebas con el personal**. Se afina después del modelo de datos.

| Bloque | Semanas calendario |
|---|---|
| 0. Base: repo, auth, roles, sedes, panel admin, marca/config por cliente, deploy | 1 |
| 1. Web pública, cuenta familiar y consentimientos versionados | 1–2 |
| 2. Reservas, aforo y pagos con Mercado Pago | 2–3 |
| 3. Check-in y operación del salto | 1–1,5 |
| 4. Gastronomía: carta, QR, cuentas, comandas y KDS | 2–3 |
| 5. Caja/POS y agente de impresión | 1,5–2 |
| 6. Facturación con ARCA, incluida la homologación | 1,5–2,5 |
| 7. Eventos y cumpleaños con invitaciones | 1,5–2 |
| 8. Fidelización y vouchers | 1–1,5 |
| 9. CRM y automatizaciones | 1,5–2 |
| 10. Compras, proveedores y reportes | 1,5–2 |
| 11. Bandeja de mensajes unificada | 2–3 (más trámite de Meta, que no depende de nosotros) |
| 12. Migración desde Neftis | ~1 (depende del formato de exportación) |

- MVP de reservas online (bloques 0 a 3): ~5–7 semanas.
- Local operando completo (bloques 0 a 6): ~11–15 semanas; con migración, unas **12–16**.
- v1 completa: ~**5–6 meses**. Algunos bloques se pueden paralelizar.

**Aviso:** esta tabla se hizo antes de decidir "desarrollo nuevo con núcleo + módulos y sin reutilizar código de menu-qr". Hay que **recalcularla** cuando se defina el modelo de datos y el alcance del núcleo reutilizable. Como no se trae código de menu-qr, solo se ahorra la experiencia de diseño (no horas de código) en los bloques 4, 5 y 10, y el núcleo genérico puede sumar tiempo en el bloque 0.

## 2. Orden de ejecución acordado

1. **Visión** a nivel medio/alto (hecho: ver `01`).
2. **Modelo de datos** (revisado, en `09`).
3. **Plan por etapas** y estimación (en `10`; alcance y orden de la entrega 1 cerrados el 2026-11-14).
4. Ejecución.

### Etapas de entrega (decidido por el usuario)

Se planifica **todo el proyecto** (el modelo de datos cubre todo), pero se entrega por etapas:

1. **Entrega 1: web (con gestor de contenidos) y gestión de reservas.**
2. **Entrega 2: gastronomía.**
3. El resto (fidelización, CRM, bandeja de mensajes, compras, etc.) a ordenar después.
4. **Gestión de personal** (ficha, fichaje desde el celular con ubicación, liquidación de sueldos de jornalizados y mensualizados): pedida por el usuario el 2026-11-14 para una etapa siguiente; sin planificar ni estimar todavía. La liquidación de sueldos lleva un **plan específico y meticuloso** aparte (ver `16`).

Mientras tanto, la caja y la gastronomía del local siguen en el sistema actual (Neftis): habrá un período de convivencia.

### Alcance de la entrega 1 (cerrado el 2026-11-14, flexible)

> **Entran todos los puntos de abajo menos los combos de comida en el check-in.** El alcance es flexible: **lo más importante son las reservas**, y la web con CMS se entrega junto si llega a tiempo (ver `10`, sección 5.3). Lo que sigue queda como antecedente de cómo se discutió.

Seguro: base del sistema, diseño y tema, CMS, cuenta familiar, consentimientos versionados, reservas con aforo, pagos con Mercado Pago (parciales), descuentos en la reserva.

Puntos que estaban a definir (resueltos: entran todos menos el 4):
1. **Cobro presencial del salto en recepción** (caja propia para salto y medias) o si eso sigue en Neftis hasta la entrega 2.
2. **Facturación con ARCA** de lo que se cobra online. Si no entra, hay que ver cómo se facturan las reservas pagadas por la web durante la convivencia.
3. **Check-in** con QR y validación de consentimientos.
4. **Combos en el check-in:** sin gastronomía todavía, ¿se venden como productos simples sin comanda, o esperan a la entrega 2?
5. **Cumpleaños y eventos** (reserva de paquetes), **importación de contingentes** y **gift cards**.
6. **Migración de clientes** desde Neftis.

La estimación gruesa que había acá quedó reemplazada: la vigente es la de `10`, sección 5 (entrega 1 completa ≈ 20,5 semanas, con las reservas listas alrededor de la 18,5).

## 3. Decisiones técnicas

**Cerradas (por el usuario):**
1. **ORM:** Drizzle.
2. **Base de código:** desarrollo completamente nuevo; menu-qr solo como referencia, sin integración ni código reutilizado.
3. **Alojamiento:** como conmomet (dos ambientes en dos servidores Railway; `main` → imagen Docker con deploy manual a producción; `develop` → deploy automático a test).
4. **Nombre:** Family Jump, por ahora.
5. **Replicabilidad:** mismo código en otro servidor, con logos, configuraciones y módulos propios de cada cliente; sin multi-tenant.
6. **Estructura del repo:** repo único sin carpetas por cliente; configuración de plataforma y de negocio en la base, secretos en variables de entorno, temas opcionales (ver `02`, sección 8).
7. **Una sola app Next organizada por módulos** (no monorepo de paquetes), con un solo código para todos los clientes (ver `02`, sección 2).
8. **Pruebas automáticas en cada funcionalidad** (ver `10`, sección 1.b).
9. **Ingreso de clientes con Google**, o creando un usuario con email.
10. **Impresión con PrintNode**; el agente propio, solo si hace falta por costos.
11. **Reglas de seguridad** de `14`, aceptadas en la revisión del 2026-11-14.
12. **Roles y permisos:** un rol por persona más permisos extra que solo suman, con jerarquía, como en conmomet (confirmado el 2026-11-14; ver `15`).
13. **Vínculo de cuenta por DNI con verificación:** email coincidente, código al email de la ficha o aprobación en recepción (confirmado el 2026-11-14; ver `14`, sección 2.2).
14. **Orden de la entrega 1:** CMS al final, para que las reservas no dependan de él (confirmado el 2026-11-14; ver `10`, sección 5.3).
15. **Medias en la entrega 1:** sin control de stock; se venden también por la web, el talle se marca al entregar y recepción marca la entrega (confirmado el 2026-11-14; ver `09`, sección 7.b).
16. **Ayuda:** preguntas frecuentes en la web pública y centro de ayuda en el sistema interno, como en conmomet; cada funcionalidad agrega o actualiza su ayuda. Las preguntas frecuentes tienen dos fuentes (las nuestras en el código y las del local, editables) y el local ordena todas y puede ocultar las nuestras; la ayuda interna va sin filtro, todos ven todo, con un botón de ayuda en cada pantalla (2026-11-14; ver `17`).
17. **Cambios en la base solo por migración, nunca con push** (2026-11-14; ver `02`, sección 5.b).
18. **Permisos extra sin vencimiento** (2026-11-14): un permiso extra vale hasta que alguien lo quita (ver `15`).
19. **Despliegue igual que conmomet, en un solo repositorio** (2026-11-14): una imagen de Docker publicada desde `main` con despliegue manual a producción, `develop` automático a test, migraciones al arrancar y copia diaria a R2 (ver `02`, sección 7.2).
20. **Puesto del local:** el dispositivo enrolado es el usuario genérico del local; cada acción se identifica con el PIN de quien la hace; los administradores ven lo sensible desde su propio ingreso (2026-11-14; ver `14`, sección 2.3).
21. **Superadmin por variables de entorno** (2026-11-14).
22. **Registro de feriados** con carga inicial y edición; un feriado puede tener su propio horario (2026-11-14).
23. **Comandos de ramas y versiones** `/feature-start`, `/feature-finish` y `/release`, replicados de conmomet (2026-11-14).
24. **Email preparado, sin servicio todavía** (2026-11-14).
25. **Un solo componente para cada cosa** en toda la app (2026-11-14).
26. **Lookups** sin permisos para los selectores (2026-11-14).
27. **Plan de ejecución de la etapa 0 aprobado**, con sus herramientas y decisiones propias (2026-11-14).
28. **El cliente arma su propia oferta:** paquetes de cumpleaños y eventos, packs de grupos y promociones, todo configurable desde la administración (2026-11-14; ver `09`, sección 9).
29. **Nada queda a medias:** regla general de transacciones y de operaciones con servicios externos (2026-11-14; ver `09`, sección 2.8).
30. **Auditoría mínima en toda la base:** `created_at`, `updated_at`, `created_by` y `updated_by` en cualquier tabla (2026-11-14; ver `09`, sección 1).
31. **Pantallas en vivo y cortes de red:** sin websockets en la entrega 1; aviso de "sin conexión", recuperación sola y estado completo al reconectar (2026-11-14; ver `02`, sección 5.d).
32. **Requisitos de la integración con ARCA** confirmados (2026-11-15; ver `04`, sección 10).
33. **Node 26** en lugar de Node 22 (2026-11-15; ver `02`, sección 5.c).

**Abiertas (a confirmar por el usuario):**
1. **Servicio de email:** cuál y cuándo; hace falta antes de la salida a producción (`18`, sección 9).
2. Lista de puntos del usuario para turnos/reservas y gastronomía: **primera parte recibida** (ver `07`); el usuario puede sumar más.

## 4. Pendientes fuera del proyecto

La lista única de preguntas y trámites con el cliente, su contador y su abogado pasó a **`18-preguntas-para-el-cliente.md`** (2026-11-14). Ahí cada punto indica qué etapa frena y con qué valor inicial se arranca si todavía no hay respuesta.

Lo esencial:
- Los **trámites de la semana 1** están en `18`, sección 1.
- Una sola respuesta frena el diseño de una parte: **zonas y aforo** (antes de la etapa 4). Los paquetes de cumpleaños ya no frenan: el cliente los arma él mismo.
- La **etapa 0 no depende de ninguna respuesta**.

## 5. Riesgos y notas

- **Menores de edad:** datos de niños y consentimientos → Ley 25.326 (protección de datos personales). Opt-in explícito de marketing.
- **Homologación de ARCA** y credenciales de Mercado Pago y Meta: trámites con tiempos externos.
- **Hardware real:** hay que probar con las impresoras del local antes de comprometer fechas.
- **TikTok:** acceso a mensajes directos restringido; no asumir que está disponible.
- **Núcleo vs. a medida:** disciplina para no llenar el núcleo de opciones por cliente.
- **Seguridad:** la app es pública, guarda datos de menores y cobra. Reglas y revisión por etapa en `14`.
- **Salida a producción:** sin marcha blanca ni capacitación, un error el primer sábado se paga caro. Están en el plan (`10`, "Salida a producción").
- **Simplicidad sin validar:** es el requisito central y solo se puede medir con el personal real; por eso la prueba del hito 2 es obligatoria.

## 6. Próximos pasos propuestos

1. Crear las **cuentas y accesos** de la etapa 0 (`10`, sección 1.c) e iniciar los **trámites de la semana 1** (`18`, sección 1).
2. Ejecutar la etapa 0 (`etapas/etapa-0-base.md`, ya aprobado) y **calibrar** las horas por tamaño.
3. Escribir el plan de ejecución de la etapa siguiente.
4. Investigación gastronómica y creación de la skill (ver `03`), antes de la entrega 2.
