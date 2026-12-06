// Esquema de la base. Un archivo por grupo de tablas, reexportado acá.
// Cada tabla suma `primaryKeyColumn()` y `...auditColumns()` de `../columns`
// (salvo las excepciones declaradas en ../audit.ts).
// Los cambios de esquema se aplican SOLO por migración (nunca `drizzle-kit push`).
export * from "./jobs";
export * from "./settings";
export * from "./notifications";
export * from "./auth";
export * from "./security";
export * from "./audit";
export * from "./locations";
export * from "./staff";
export * from "./staff-auth";
export * from "./health";
export * from "./web";
export * from "./media";
export * from "./customers";
export * from "./consents";
export * from "./catalog";
export * from "./pricing";
export * from "./bookings";
export * from "./sales";
