---
description: Mergea feature/<nombre> a develop. Solo opera en local — no hace fetch, pull ni push, eso lo maneja el usuario. No toca main.
argument-hint: [nombre-de-la-feature]
allowed-tools:
  - Bash(git checkout *)
  - Bash(git merge *)
  - Bash(git status *)
  - Bash(git branch *)
---

Vas a mergear `feature/$ARGUMENTS` a `develop` en este repositorio. Este comando trabaja **solo en local**: nunca hagas `fetch`, `pull` ni `push` — esa responsabilidad es del usuario. No toca `main` — eso lo hace `/release` después de probar en el ambiente de test.

Asumí que el usuario ya tiene `develop` actualizado localmente (pull propio) antes de correr esto.

Si `$ARGUMENTS` está vacío, detenete y pedile al usuario el nombre de la feature.

Antes de mergear, recordá la definición de terminado del proyecto (`docs/10-plan-por-etapas.md`, sección 1.b): pruebas de lo nuevo, suite completa en verde, ayuda al día y cambios de base solo por migración. Si el usuario no confirmó que la suite pasa, preguntáselo antes de seguir.

Pasos:

1. `git branch -a` y buscá `feature/$ARGUMENTS` (local o `remotes/origin/feature/$ARGUMENTS`). Si no existe, avisá "no existe esta feature" y detenete.
2. `git checkout feature/$ARGUMENTS`, después `git status --porcelain`.
   - Si hay cambios sin commitear: **detené el comando** y avisale al usuario exactamente qué archivos necesitan que commitee a mano antes de reintentar.
3. `git checkout develop`
4. `git merge --no-ff feature/$ARGUMENTS -m "Merge feature/$ARGUMENTS into develop"`
   - Si hay conflicto: `git merge --abort`, avisá el conflicto y detenete. Nunca resuelvas conflictos automáticamente.

No borres la rama `feature/$ARGUMENTS` (se mantiene en el repo, igual que en conmomet).

Al terminar, resumí claramente si se mergeó a develop, y recordale al usuario que tiene que pushear `develop` él mismo (eso es lo que dispara el redeploy del ambiente de test en Railway, después de que pasan las pruebas) antes de correr `/release`.
