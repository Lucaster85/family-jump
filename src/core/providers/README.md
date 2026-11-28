# Proveedores externos

Todo servicio externo (pagos, ARCA, impresión, email, almacenamiento) se usa **detrás de una interfaz propia**.
Cada proveedor es una carpeta:

```
src/core/providers/<nombre>/
  index.ts   la interfaz (el contrato) y quién la elige según la configuración
  real.ts    la implementación que habla con el servicio de verdad
  fake.ts    el doble de prueba: en memoria, sin red, con control de fallos para las pruebas
```

Reglas:

- Las pruebas **nunca** llaman a un servicio externo: usan `fake.ts`.
- Ningún servicio externo se llama adentro de una transacción de base de datos.
- La prueba `tests/structure/providers.test.ts` verifica que cada carpeta tenga los tres archivos.
