# Buscar y cargar un cliente

En **Clientes** buscás a una familia que ya vino y cargás una nueva. Los datos se cargan **una sola vez**: la próxima visita, se busca y listo.

Necesitás el permiso **Ver clientes** para buscar y **Cargar y editar clientes** para cargar. Recepción los tiene los dos, también desde la tablet con PIN.

## Buscar

1. Entrá a **Clientes**. El buscador ya está listo para escribir.
2. Escribí cualquiera de estos datos:
   - **Documento**, con o sin puntos: `30.123.456` o `30123456`.
   - **Teléfono**, como lo dicten: `11 2345 6789`, `011 15 2345 6789` o `+54 9 11 2345-6789` encuentran al mismo.
   - **Email**.
   - **Nombre o apellido**, del responsable **o de uno de los chicos**: "Valen Pérez" encuentra a la mamá de Valentina Pérez. No importan las mayúsculas ni los acentos.
3. Tocá el cliente para abrir su ficha.

Sin escribir nada, la lista muestra los últimos clientes que se cargaron o se tocaron. Las **notas para el ingreso** nunca aparecen en la lista: solo en la ficha.

## Cargar una familia nueva

1. Tocá **Nuevo cliente**.
2. Completá el **responsable**: nombre, apellido y al menos uno de **teléfono**, **email** o **documento** (para encontrarlo la próxima vez).
3. Si el adulto también salta, prendé **También salta**: se suma como participante con sus mismos datos. Para eso hace falta su **fecha de nacimiento**.
4. Tocá **Agregar un chico** por cada chico: nombre, apellido y **fecha de nacimiento** (es obligatoria). Podés cargar hasta 10 de una vez.
5. Tocá **Guardar**. Se abre la ficha de la familia.

Si tocás **Guardar** dos veces, la familia se carga una sola vez.

## "¿Es esta persona?"

Cuando escribís un documento, un teléfono o un email que **ya tiene otra ficha**, arriba aparece el aviso **¿Es esta persona?** con su nombre. Si es la misma, tocá **Abrir su ficha** en vez de cargarla de nuevo. Si no es (por ejemplo, el teléfono es de la abuela), podés guardar igual: el sistema no lo impide.

Si después aparecen dos fichas de la misma persona, se pueden unir (lo hace un encargado).

<!-- ref: src/core/customers/normalize.ts, src/core/customers/search.ts, src/core/customers/service.ts, src/modules/customers/actions/customer-actions.ts, src/modules/customers/components/new-customer-form.tsx, src/modules/customers/components/customer-search.tsx, src/app/admin/clientes/page.tsx, src/app/admin/clientes/nuevo/page.tsx -->
