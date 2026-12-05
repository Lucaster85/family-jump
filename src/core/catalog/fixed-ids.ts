/**
 * Identificadores fijos de las cuatro unidades de negocio que carga la migración
 * `drizzle/0028_seed_business_units.sql` (plan de la etapa 3, R4). Mantener igual a esa migración.
 * Ninguna regla del código depende de estas unidades: el local las renombra, las ordena o las archiva.
 * Los usan las pruebas, para restaurarlas entre casos.
 */
export const SEED_BUSINESS_UNITS = [
  { id: "01M93MMHTAHKT4XHHPZK647ESK", name: "Salto", position: 1 },
  { id: "01M93MMHTAQYEJW4F4WD086A42", name: "Tienda", position: 2 },
  { id: "01M93MMHTAA11S4Q1A7QHHBKFP", name: "Eventos", position: 3 },
  { id: "01M93MMHTA9Z3JA4JJQ4337Y2K", name: "Gastronomía", position: 4 },
] as const;
