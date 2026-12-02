# Estado del consentimiento de cada chico

En la ficha del cliente, cada persona de la **familia** muestra el estado de su firma del **deslinde para saltar**:

| Lo que ves | Qué significa | Qué hacer |
|---|---|---|
| **Firmado hasta el 01/12/2027** (verde) | Tiene una firma vigente. La fecha es cuándo vence. | Nada. |
| **Firmado** (verde) | Tiene una firma que no vence: vale hasta que se publique un texto nuevo que exija volver a firmar. | Nada. |
| **Hay un texto nuevo para firmar** (amarillo) | Firmó una versión anterior y el admin publicó un **cambio importante**. | Que vuelva a firmar. |
| **Se venció el 30/11/2026** (rojo) | Su firma venció (por ejemplo, el deslinde vale un año). | Que vuelva a firmar. |
| **Falta firmar** (rojo) | Nunca firmó. | Que firme. |

Un chico puede estar firmado por **cualquiera de sus responsables**: si lo firmó la mamá, también figura como firmado en la ficha del papá.

Una **corrección menor** del texto no cambia nada: las firmas anteriores siguen valiendo. Si no hay ningún deslinde publicado, no se muestra ningún estado.

<!-- ref: src/core/consents/coverage.ts, src/core/consents/coverage-text.ts, src/core/consents/signatures.ts, src/app/admin/clientes/[id]/page.tsx -->
