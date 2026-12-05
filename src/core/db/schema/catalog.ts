import {
  foreignKey,
  index,
  int,
  mysqlTable,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { archivedColumn, auditColumns, idColumn, primaryKeyColumn } from "../columns";

/**
 * Catálogo (núcleo, sin módulo; plan de la etapa 3, R1). Paso CA1: unidades de negocio y categorías.
 */

/**
 * Unidades de negocio (R4): una lista que edita el cliente (nombre y orden; se archivan). Sirven para
 * los reportes por rubro y para etiquetar el comprobante. La migración carga cuatro con identificador
 * fijo (`src/core/catalog/fixed-ids.ts`); el código no depende de ninguna.
 */
export const businessUnits = mysqlTable(
  "business_units",
  {
    id: primaryKeyColumn(),
    name: varchar("name", { length: 60 }).notNull(),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [index("business_units_position_idx").on(table.position)],
);

/**
 * Categorías de productos en dos niveles como máximo (R5): una subcategoría tiene madre y no tiene
 * hijas. La unidad de negocio por defecto se propone al cargar un producto de la categoría.
 */
export const productCategories = mysqlTable(
  "product_categories",
  {
    id: primaryKeyColumn(),
    name: varchar("name", { length: 60 }).notNull(),
    parentId: idColumn("parent_id").references((): AnyMySqlColumn => productCategories.id),
    defaultBusinessUnitId: idColumn("default_business_unit_id"),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("product_categories_parent_idx").on(table.parentId, table.position),
    // Nombre propio: el automático supera los 64 caracteres de MySQL.
    foreignKey({
      name: "product_categories_business_unit_fk",
      columns: [table.defaultBusinessUnitId],
      foreignColumns: [businessUnits.id],
    }),
    index("product_categories_business_unit_idx").on(table.defaultBusinessUnitId),
  ],
);
