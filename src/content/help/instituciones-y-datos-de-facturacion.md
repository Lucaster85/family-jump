# Instituciones y datos de facturación

## Datos para facturar a un cliente

Si un cliente pide **factura A** (o una factura B con sus datos), en su ficha, en **Facturación**, tocá **Agregar datos para factura A** y completá:

- **CUIT:** con o sin guiones. El sistema revisa el número verificador: si hay un número mal escrito, no lo guarda.
- **Razón social** y **domicilio fiscal**.
- **Condición frente al IVA:** Responsable Inscripto, Monotributo, Exento o Consumidor final.

Un cliente puede tener hasta **5** datos de facturación (por ejemplo, su empresa y la de su pareja). Uno queda **por defecto**: es el que se propone al facturar. **Usar por defecto** cambia cuál es, y **Quitar** lo saca de la lista.

## Instituciones

Las **instituciones** son escuelas, empresas o grupos que vienen en **contingente**. Aparecen en **Clientes → Instituciones** solo si el módulo **Grupos y contingentes** está prendido.

1. Tocá **Nueva institución**.
2. Completá el **nombre** y el **tipo** (escuela, empresa u otro).
3. Elegí el **responsable**: el adulto que firma y responde por el grupo. Tiene que estar cargado como cliente; buscalo por nombre, documento o teléfono.
4. Opcional: persona, teléfono y email de contacto, y el CUIT.
5. Tocá **Guardar**. Se abre la ficha de la institución, donde también se cargan sus **datos de facturación**, igual que los de un cliente.

**Archivar** saca a la institución de la lista y de los selectores, sin borrar sus datos.

<!-- ref: src/core/customers/cuit.ts, src/core/customers/organizations.ts, src/modules/customers/actions/organization-actions.ts, src/modules/customers/components/billing-section.tsx, src/modules/customers/components/organizations.tsx, src/app/admin/clientes/instituciones/page.tsx, src/app/admin/clientes/instituciones/[id]/page.tsx -->
