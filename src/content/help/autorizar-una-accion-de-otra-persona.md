# Autorizar una acción de otra persona

A veces quien está operando **no tiene permiso** para una acción (por ejemplo, anular una venta o dar un descuento por encima de su tope). Para esos casos **otra persona que sí tiene el permiso** la autoriza ahí mismo, sin cambiar los permisos de nadie.

## Si te toca pedir la autorización

1. Empezás la acción y el sistema te avisa que hace falta autorización.
2. Pedile a una persona con permiso (por ejemplo, un encargado) que **toque su nombre** en la pantalla.
3. Esa persona ingresa **su PIN** en el puesto.
4. La acción se hace.

## Si te toca autorizar

1. Tocá **tu nombre** en el diálogo que aparece.
2. Ingresá **tu PIN**.

**Tenés que tener el permiso** de la acción: si no, el sistema no te deja. Y la autorización es para **esa acción y esos datos**, por 2 minutos y **una sola vez**.

## Queda registrado

La auditoría guarda **a las dos personas**: quien operaba y quien autorizó, con el motivo.

<!-- ref: src/core/staff-auth/approvals.ts, src/modules/staff-auth/actions/operator-actions.ts, src/modules/_shared/action.ts -->
