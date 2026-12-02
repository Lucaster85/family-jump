# Family Jump

Plataforma de gestión para un local de camas elásticas y saltos para niños y adolescentes, con patio de comidas. Una sola web propia con dominio y marca propios (reservas, consentimientos, carta, cuenta familiar) más el sistema interno del local (check-in, caja, comandas, facturación, administración). Una instalación por cliente, con código replicable.

**Estado:** planificación a nivel de tareas completa y estimación verificada; el **plan de ejecución de la etapa 0 está escrito y aprobado**; los de las demás etapas se escriben antes de ejecutarlas, con una **revisión general hecha el 2026-11-14** (seguridad, modelo de datos, plan y estimación). Roles, vínculo de cuenta por DNI y orden de la entrega 1 quedaron confirmados ese día. Las medias van sin control de stock en la entrega 1 (decidido, con su manejo confirmado). Quedan preguntas para el cliente, su contador y su abogado, y la calibración después de la etapa 0. **Código:** la etapa 0 (base del sistema) y la etapa 1 (web pública y gestor de contenidos) están ejecutadas; la etapa 2 (clientes, familias y consentimientos) está ejecutada y espera que el usuario corra la suite completa; la etapa 3 espera su plan de ejecución.

## Documentación

| Doc | Contenido |
|---|---|
| [00-contexto-y-decisiones](docs/00-contexto-y-decisiones.md) | Qué construimos, decisiones tomadas y recomendaciones aún no confirmadas |
| [01-vision-y-modulos](docs/01-vision-y-modulos.md) | Mapa de módulos y prioridades |
| [02-arquitectura](docs/02-arquitectura.md) | Código compartido vs. instalaciones, monorepo, relación con menu-qr, stack |
| [03-gastronomia-comandas](docs/03-gastronomia-comandas.md) | Cómo funciona un sistema de comandas, roles, caja e impresión |
| [04-facturacion-y-contabilidad](docs/04-facturacion-y-contabilidad.md) | Comprobantes fiscales e internos, unidades de negocio, puntos de cobro |
| [05-referencias](docs/05-referencias.md) | Neftis, Altitude Belgrano, menu-qr |
| [06-estimacion-y-pendientes](docs/06-estimacion-y-pendientes.md) | Estimación, orden de ejecución, decisiones abiertas y pendientes con el cliente |
| [07-requisitos-turnos-y-gastronomia](docs/07-requisitos-turnos-y-gastronomia.md) | Notas del usuario sobre reservas, pagos, comandas, stock y reportes, con su impacto en el modelo |
| [08-web-y-cms](docs/08-web-y-cms.md) | Web institucional y gestor de contenidos con autonomía total del cliente |
| [09-modelo-de-datos](docs/09-modelo-de-datos.md) | Modelo de datos lógico de todo el proyecto, por módulo y por entrega |
| [10-plan-por-etapas](docs/10-plan-por-etapas.md) | Etapas, tareas con tamaño, hitos y estimación en horas y semanas (borrador para revisar) |
| [11-referencia-altitude](docs/11-referencia-altitude.md) | Estética, mapa del sitio y reglas de negocio de Altitude Belgrano, adaptables a Family Jump |
| [12-impresion](docs/12-impresion.md) | Opciones para imprimir tickets y comandas desde la web (PrintNode, QZ Tray, kiosco, agente propio), costos y decisión |
| [13-sin-internet](docs/13-sin-internet.md) | Qué pasa si se corta internet: niveles de solución, app híbrida y qué decidir ahora para no cerrarse el camino |
| [14-seguridad-y-datos-personales](docs/14-seguridad-y-datos-personales.md) | Reglas de seguridad: ingreso, permisos, datos de menores, pagos, CMS, backups, y lo que hay que validar con abogado y contador |
| [15-roles-y-permisos](docs/15-roles-y-permisos.md) | Roles, permisos por persona, jerarquía y autorización en el momento, tomando como referencia conmomet |
| [16-gestion-de-personal](docs/16-gestion-de-personal.md) | Notas para una etapa siguiente: ficha del personal, fichaje desde el celular con ubicación y liquidación de sueldos (jornalizados y mensualizados) |
| [17-ayuda](docs/17-ayuda.md) | Preguntas frecuentes de la web pública y centro de ayuda del sistema interno (como en conmomet), con la regla de actualizar la ayuda en cada funcionalidad |
| [18-preguntas-para-el-cliente](docs/18-preguntas-para-el-cliente.md) | Lista única de preguntas y trámites pendientes con el cliente, su contador y su abogado, con qué etapa frena cada uno |
| [etapas/etapa-0-base](docs/etapas/etapa-0-base.md) | **Plan de ejecución de la etapa 0**, tarea por tarea, para ejecutar con Sonnet (aprobado) |
| [etapas/etapa-1-web-y-cms](docs/etapas/etapa-1-web-y-cms.md) | Plan de ejecución de la etapa 1: web pública y gestor de contenidos (aprobado y ejecutado) |
| [etapas/etapa-2-clientes-y-consentimientos](docs/etapas/etapa-2-clientes-y-consentimientos.md) | Plan de ejecución de la etapa 2: clientes, familias y consentimientos (aprobado y ejecutado; revisión de seguridad en `etapa-2-revision-de-seguridad.md`) |

**Referencias de diseño:** capturas en [`design-references/`](design-references/README.md), ordenadas por tema.

**Entregas:** se planifica todo el proyecto. La entrega 1 es la web (con CMS) y la gestión de reservas al 100 %: lo más importante son las reservas (listas alrededor de la semana 18,5) y la web con CMS se entrega junto si llega a tiempo (entrega completa alrededor de la semana 20,5, más dos de marcha blanca). La gastronomía va en la entrega 2 (≈ 6 semanas más). La gestión de personal queda registrada para una etapa posterior, sin estimar.

## Desarrollo local

Requisitos: **Node 26** (ver `.nvmrc`; con nvm alcanza con `nvm use`) y una **MySQL 8 o superior en localhost** (sin Docker).

```bash
nvm use
npm install
cp .env.example .env        # completá los valores que haga falta (usuario y clave de tu MySQL)
npm run db:migrate          # aplica las migraciones sobre tu base local
npm run dev                 # http://localhost:3000
```

Una sola vez, creá la base y el usuario en tu MySQL local (con la collation que pide el proyecto, `utf8mb4_0900_ai_ci`):

```sql
CREATE DATABASE family_jump CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'family_jump'@'localhost' IDENTIFIED BY 'cambiame';
GRANT ALL PRIVILEGES ON family_jump.* TO 'family_jump'@'localhost';
```

Ponele esa misma clave en `DATABASE_URL` y `MIGRATION_DATABASE_URL` del `.env`. (Las pruebas de integración de P2 usan otra base aparte, que se crea de la misma forma.)

| Comando | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` / `format:check` | Controles estáticos (`format` aplica el formato) |
| `npm test` | Pruebas unitarias y de integración (`test:unit`, `test:integration`; `test:e2e` aparte) |
| `npm run db:generate` | Genera la migración a partir de un cambio en `src/core/db/schema/` |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:check` | Falla si el esquema del código y las migraciones no coinciden |

**No existe un comando de `push`:** todo cambio de base va por migración generada y versionada (`docs/02-arquitectura.md`, sección 5.b). Una migración ya aplicada no se edita: se corrige con otra.

Las variables de entorno se validan en `src/core/env.ts` (el único lugar que lee `process.env`); la lista está en `.env.example`.

## Próximo paso

1. Crear las cuentas y accesos de la etapa 0 ([10](docs/10-plan-por-etapas.md), sección 1.c) e iniciar los trámites de la semana 1 ([18](docs/18-preguntas-para-el-cliente.md), sección 1).
2. Ejecutar la etapa 0 con Sonnet, paso por paso ([etapa-0-base](docs/etapas/etapa-0-base.md), aprobado), y calibrar la estimación.
3. Escribir el plan de ejecución de la etapa siguiente antes de ejecutarla.
