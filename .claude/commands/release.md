---
description: Mergea develop a main, decide el nivel de versión semver, bumpea package.json y crea el tag con un resumen propio. Solo opera en local — no hace fetch, pull ni push; el push (que dispara la publicación de la imagen de producción) queda a cargo del usuario.
allowed-tools:
  - Bash(git checkout *)
  - Bash(git merge *)
  - Bash(git log *)
  - Bash(git diff *)
  - Bash(git tag *)
  - Bash(git add *)
  - Bash(git commit *)
  - Bash(git status *)
  - Edit
---

Vas a promover `develop` a `main` en este repositorio, con bump de versión y tag. Este comando trabaja **solo en local**: nunca hagas `fetch`, `pull` ni `push`. El push a `main` y a `develop` queda a cargo del usuario, después de que termines. La nota del tag la redactás vos (Claude), no se la pidas al usuario.

Asumí que el usuario ya tiene actualizados localmente `develop` y `main` (pull propio) antes de correr esto.

Recordá cómo se despliega este proyecto (`docs/02-arquitectura.md`, sección 7.2): el push a `main` hace que GitHub Actions corra las pruebas y **publique la imagen de Docker**; el despliegue a producción en Railway es **manual**, cliente por cliente.

### 1. Relevar qué hay para liberar

Mirá qué entra en este release (en local): `git log main..develop --oneline`.

Si no hay commits nuevos, avisá "no hay nada para liberar" y terminá sin tocar nada más.

Revisá si el release trae **migraciones** (`git diff main..develop --stat -- drizzle/`). Si las trae, avisalo: antes de desplegar a producción hay que hacer la copia de la base (`docs/operacion/despliegue.md`).

### 2. Merge local

`git checkout main` y `git merge --no-ff develop -m "Merge develop into main"`.

Si hay conflicto: `git merge --abort`, avisá y detenete. Nunca resuelvas conflictos automáticamente.

### 3. Decidir el nivel de versión

Leé la versión actual en `package.json`. Analizá los commits y el diff mergeado para proponer el nivel de bump:

- **major**: rompe compatibilidad (migraciones destructivas, cambios de contrato).
- **minor**: funcionalidad nueva.
- **patch**: fixes, ajustes menores, refactors sin cambio de comportamiento.

Si no es claro, default a **patch**.

### 4. Redactar la nota del tag y confirmar con el usuario (obligatorio)

Redactá vos mismo (no se lo pidas al usuario) un mensaje corto para el tag, en formato de puntos, con los cambios principales a alto nivel — pensalo como el resumen que alguien leería en 10 segundos para entender qué trajo este release, no un changelog detallado commit por commit. Un punto por cambio o funcionalidad relevante; agrupá fixes menores si son varios. Si el release trae migraciones, decilo en un punto.

Mostrale en el chat: versión actual, nivel propuesto y versión resultante (X.Y.Z), y la nota del tag que redactaste. **Pedí confirmación explícita antes de seguir** — no asumas aprobación. Si el usuario pide ajustar el nivel (patch/minor/major), reescribir la nota, o cancelar, hacé caso a eso en lugar de seguir con lo propuesto.

### 5. Bump de versión y commit

Con la confirmación: editá el campo `version` en `package.json` a X.Y.Z (usá `Edit`, no `npm version`).

`git add package.json` y `git commit -m "Actualizar versión a X.Y.Z"` (sobre `main`, ya tenés que estar parado ahí desde el paso 2).

### 6. Tag

`git tag -a X.Y.Z -m "<nota en puntos redactada y confirmada en el paso 4>"`.

### 7. Propagar el bump a develop (local)

`git checkout develop && git merge main --no-edit`. No hagas push.

### 8. Resumen final y qué le queda al usuario

Reportá: versión liberada y tag creado (en local, todavía no en origin). Recordale al usuario que tiene que pushear él mismo:
- `git push origin main --tags` — esto dispara las pruebas y la publicación de la imagen de producción.
- `git push origin develop`, para propagar el bump de versión.

Y que el despliegue a producción en Railway se hace a mano después, con la imagen publicada, siguiendo `docs/operacion/despliegue.md`.
