# Vincular la cuenta web de un cliente

Un cliente que ya venía (cargado en recepción o traído del sistema anterior) se crea una **cuenta en la web**. Para que no tenga que cargar todo de nuevo, su cuenta se **vincula** con la ficha que ya existía. El documento solo **no alcanza**: cualquiera puede escribir un DNI ajeno, así que el vínculo siempre se **verifica**.

## Cómo se vincula

- **Mismo email:** si el email de su cuenta (ya verificado) es el mismo que el de su ficha, la web le ofrece **Traer mis datos** y se vincula sola.
- **Con un código:** si pone un documento que ya tiene ficha, le mandamos un **código de 6 dígitos al email que figura en esa ficha** (no al de la cuenta nueva). Con el código, trae sus datos y los de sus chicos.
- **En recepción:** si la ficha no tiene email, si ya no lo usa o si no hay servicio de email, el pedido queda **pendiente** y se confirma en recepción.

La web le muestra siempre el mismo mensaje, haya o no una ficha con ese documento: así nadie puede averiguar si un documento está cargado.

## Aprobar un pedido en recepción

1. Buscá a la persona. En **Clientes → Filtros → Cuenta web → Con vínculo pendiente** ves las fichas con pedidos.
2. En la ficha aparece **Pedido para vincular una cuenta web**, con el email de la cuenta y la fecha.
3. **Pedile el documento** y comprobá que es la persona de la ficha.
4. Tocá **Aprobar (mostró su documento)**, elegí tu nombre e ingresá **tu PIN**. El vínculo queda a tu nombre.

Se aprueba solo desde un **puesto del local**. Al aprobar, la cuenta web ve los datos y los chicos de la ficha (si al completar sus datos se había creado una ficha nueva, se une sola a la anterior). Si no es la persona, tocá **Rechazar**.

Necesitás el permiso **Aprobar vínculos de cuenta** (recepción, encargado y admin lo tienen).

<!-- ref: src/core/customers/link.ts, src/modules/customers/actions/portal-actions.ts, src/modules/customers/actions/customer-actions.ts, src/modules/customers/components/link-requests.tsx, src/modules/customers/components/portal.tsx, src/modules/staff-auth/components/approval-dialog.tsx, src/app/(public)/cuenta/vincular/page.tsx -->
