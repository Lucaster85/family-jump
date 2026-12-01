# Preguntas frecuentes de la web

La web tiene una página de **Preguntas frecuentes** (`/preguntas-frecuentes`) con buscador, pensada para el celular. Acá decidís qué preguntas se ven y en qué orden.

Necesitás el permiso **Preguntas frecuentes de la web**, y el módulo **Web y contenidos** tiene que estar prendido (lo prende el superadmin desde **Plataforma**). Con el módulo apagado, la página no existe.

## De dónde salen las preguntas

Hay dos tipos, y en la web se ven **mezcladas**, sin distinguirlas:

- **Del sistema** (llevan la etiqueta *Del sistema*): explican cómo funciona el sistema, por ejemplo cómo entrar con Google. Las mantenemos nosotros y **se actualizan solas** con cada versión, así nunca quedan desactualizadas. **No podés editar su texto**, pero sí **ocultarlas** y **ordenarlas**.
- **Tuyas**: las que agregás vos (por ejemplo, «¿Puedo llevar torta?»). Las editás y las borrás cuando quieras.

Una pregunta nueva del sistema aparece **al final de su sección** hasta que la reubiques.

## Ordenar y ocultar

1. Entrá a **Web → Preguntas frecuentes**.
2. Con las flechas **Subir** y **Bajar** cambiás el lugar de una pregunta dentro de su sección, o el de una sección entera.
3. El interruptor **Se muestra en la web** oculta o muestra una pregunta o una sección. Lo oculto sigue acá, listo para volver.

## Agregar una pregunta tuya

1. Tocá **Agregar pregunta** en la sección que quieras (o **Agregar sección** si hace falta una nueva).
2. Escribí la **pregunta** y la **respuesta**. En la respuesta podés usar **Negrita**, **Lista** y **Link** con los botones de arriba, y ver cómo queda con **Vista previa**.
3. Los links tienen que empezar con **https://** (o ser direcciones del propio sitio). Un link con otro formato no se acepta.
4. Tocá **Guardar**.

Solo se borra una sección **tuya y vacía**; las del sistema se ocultan.

<!-- ref: src/core/web/faq.ts, src/core/web/faq-store.ts, src/core/web/richtext.ts, src/content/faq/index.ts, src/modules/web/faq.ts, src/modules/web/actions/faq-actions.ts, src/modules/web/components/faq-manager.tsx, src/app/admin/web/preguntas-frecuentes/page.tsx, src/app/(public)/preguntas-frecuentes/page.tsx -->
