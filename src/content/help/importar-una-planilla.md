# Importar una planilla

Podés cargar muchos datos de una vez desde una planilla de Excel (.xlsx) o un archivo CSV, en lugar de cargarlos de a uno. Se hace en **tres pasos**: subir el archivo, revisar lo que encontramos y confirmar.

Necesitás el permiso del tipo de datos que vas a importar (por ejemplo, el de configuración para los feriados).

## Paso a paso

1. Entrá a **Más → Importaciones**.
2. En la tarjeta del tipo de datos que querés cargar, tocá **Elegir archivo** y elegí tu planilla. La primera fila tiene que tener los **nombres de las columnas**; la tarjeta te dice cuáles son. Da igual si están en mayúsculas o con acentos.
3. Esperá unos segundos: el sistema **revisa el archivo** en segundo plano.
4. **Revisá el resultado.** Te decimos cuántas filas están bien y cuántas tienen errores. De cada error te mostramos la **fila**, la **columna** y el **motivo**, para que lo corrijas en tu planilla.
5. Tocá **Importar N filas** para confirmar. Solo se cargan las filas que están bien; las que tienen error se omiten (podés corregirlas y subir el archivo de nuevo).
6. Cuando termina, la importación queda como **Importada** en el **Historial**.

Si te arrepentís antes de confirmar, tocá **Cancelar**.

## Cosas a tener en cuenta

- El archivo se guarda en un lugar privado solo mientras se revisa y se importa. **Cuando termina, se borra.**
- Si falta una columna obligatoria, el sistema te lo avisa y no importa nada.
- El máximo es de 10 MB y 20.000 filas por archivo.
- Si algo se interrumpe a la mitad, lo que ya se guardó se conserva y la importación queda como "Con problemas": volvé a subir el archivo, pero solo con las filas que faltan.

<!-- ref: src/core/imports/service.ts, src/core/imports/importers.ts, src/core/imports/table.ts, src/modules/imports/actions/import-actions.ts, src/modules/imports/components/import-wizard.tsx, src/app/admin/importaciones/page.tsx -->
