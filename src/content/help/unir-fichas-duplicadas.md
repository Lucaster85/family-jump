# Unir fichas duplicadas

A veces la misma persona queda cargada **dos veces** (una vez en recepción y otra desde la web, o con el teléfono distinto). Las dos fichas se **unen en una**, con todo lo de las dos.

Necesitás el permiso **Unir fichas duplicadas** (encargado y admin), con tu usuario y contraseña: desde un puesto con PIN no se puede.

## Unir dos fichas

1. Abrí una de las dos fichas y tocá **Unir con otra ficha**.
2. Buscá la otra (por documento, teléfono o nombre).
3. Mirá las dos lado a lado y elegí **¿Cuál queda?**. Viene elegida la que tiene **cuenta web** o, si ninguna tiene, la más antigua.
4. Tocá **Unir** y confirmá.

Qué pasa:

- La que queda se **completa** con los datos que le faltaban (documento, teléfono, email, fecha de nacimiento). Las **notas** de las dos se juntan.
- Pasan a la que queda: los **chicos** (si los dos tenían al mismo, queda una vez), las **firmas**, los **datos de facturación**, las **comunicaciones** y las **instituciones** de las que era responsable.
- Si solo la otra tenía **cuenta web**, la cuenta pasa a la que queda.
- La otra **deja de aparecer**: si alguien la abre, lo lleva a la que quedó.

**Dos fichas con cuenta web no se unen:** cada cuenta es de una persona. **No se puede deshacer**: queda registrado en la auditoría quién lo hizo y qué se movió.

## Un chico repetido en la familia

Si en la familia hay dos chicos que parecen el mismo (mismo nombre y apellido, o mismo nombre y fecha de nacimiento), aparece **¿Son la misma persona?** con el botón **Unir**. También podés tocar **¿Hay un chico repetido? Unir dos chicos** y elegir cuál **queda** y cuál **se une**. Queda uno solo, con las **firmas de los dos**.

<!-- ref: src/core/customers/merge.ts, src/modules/customers/actions/merge-actions.ts, src/modules/customers/components/merge.tsx, src/app/admin/clientes/[id]/page.tsx -->
