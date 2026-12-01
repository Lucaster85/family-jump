# Banners promocionales

Un **banner** es un aviso que se ve arriba de la web: una promoción, un horario especial, una novedad. Lo cargás con sus **fechas** y **aparece y desaparece solo**.

Necesitás el permiso **Páginas de la web**, y el módulo **Web y contenidos** tiene que estar prendido (lo prende el superadmin desde **Plataforma**).

## Crear un banner

1. Entrá a **Web → Banners** y tocá **Nuevo banner**.
2. Completá:
   - **Nombre:** solo para reconocerlo en la lista.
   - **Dónde se ve:** **arriba de todas las páginas** o solo **arriba del inicio**.
   - **Foto para escritorio** y **foto para celular:** de la biblioteca (**Web → Medios**). Son opcionales; si falta una de las dos, se usa la otra. Sin fotos, el banner es una franja del color de tu marca.
   - **Texto:** hasta 120 caracteres.
   - **Botón y link:** opcionales, van juntos. El link es una página del sitio (como **/promos**) o una dirección que empiece con **https://**.
3. Mirá la **vista previa** en celular y en escritorio antes de guardar.
4. Tocá **Guardar**.

El banner necesita al menos un texto o una foto.

## Las fechas

- **Comienza** y **Termina** son opcionales y están en la **hora del negocio**.
- Antes de comenzar, el banner aparece como **Programado** y no se ve. Cuando llega la hora, empieza a verse solo.
- Al pasar la hora de **Termina**, deja de verse solo y aparece como **Vencido**.
- Sin fechas, se ve siempre mientras esté **Activo**.

## Si hay más de uno a la vez

En cada lugar se muestra **un solo banner**: el que esté vigente y tenga la **prioridad** más alta (un número de 0 a 100). Si empatan, se ve el que empezó más tarde.

## Apagar y borrar

El interruptor **Activo** apaga un banner sin perderlo: no se ve aunque esté dentro de sus fechas. **Borrar** lo elimina del todo. Una foto que usa un banner **no se puede borrar de la biblioteca** mientras el banner exista.

<!-- ref: src/core/web/banners.ts, src/core/web/banner-store.ts, src/modules/web/banners.ts, src/modules/web/actions/banner-actions.ts, src/modules/web/components/banners-manager.tsx, src/ui/public/public-banner.tsx, src/app/admin/web/banners/page.tsx -->
