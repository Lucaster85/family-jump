---
description: Crea la rama feature/<nombre> a partir de develop. Solo opera en local — no hace fetch, pull ni push, eso lo maneja el usuario.
argument-hint: [nombre-de-la-feature]
allowed-tools:
  - Bash(git checkout *)
  - Bash(git merge *)
  - Bash(git status *)
  - Bash(git branch *)
---

Vas a crear la rama `feature/$ARGUMENTS` a partir de `develop` en este repositorio (rama principal: `main`). Este comando trabaja **solo en local**: nunca hagas `fetch`, `pull` ni `push` — esa responsabilidad es del usuario, antes y después de correr el comando.

Asumí que el usuario ya hizo `pull` de `develop` y de `main` antes de correr esto.

Si `$ARGUMENTS` está vacío, detenete y pedile al usuario el nombre de la feature. Para un paso de un plan de etapa, el nombre sigue la forma `etapa-0-p1-repositorio`.

Pasos:

1. `git status --porcelain` en la rama actual. Si hay cambios sin commitear, avisá cuáles y **detenete** sin tocar nada más.
2. `git checkout develop`
3. Traé a develop lo último de la rama principal local (por si hubo hotfixes directos): `git merge main --no-edit`.
   - Si hay conflicto: `git merge --abort`, avisá el conflicto y **detenete**. Nunca resuelvas conflictos automáticamente.
4. `git checkout -b feature/$ARGUMENTS develop`

Al terminar, resumí si se creó la rama o no (y por qué). Recordale al usuario que tiene que pushear él mismo: `develop` (si hubo merge de `main` en el paso 3) y la nueva rama con `git push -u origin feature/$ARGUMENTS`.

No borres ni toques ninguna otra rama `feature/*` existente.
