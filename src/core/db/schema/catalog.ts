import {
  boolean,
  decimal,
  foreignKey,
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { archivedColumn, auditColumns, idColumn, primaryKeyColumn } from "../columns";
import { mediaAssets } from "./media";
import { priceRules } from "./pricing";

/**
 * Catálogo (núcleo, sin módulo; plan de la etapa 3, R1). Paso CA1: unidades de negocio y categorías;
 * paso CA2: productos, variantes e historial de precios.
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

/**
 * Productos (paso CA2): todo lo que se vende. El tipo (`resale`, `combo`, `timed_service`,
 * `event_package`; la entrega 2 suma `recipe` y el bloque G `gift_card`) no cambia después de creado
 * (R6). Precios **con IVA incluido**; la alícuota es un código de la lista del código (R7).
 */
export const products = mysqlTable(
  "products",
  {
    id: primaryKeyColumn(),
    name: varchar("name", { length: 120 }).notNull(),
    /** Para las tarjetas de la web. */
    shortDescription: varchar("short_description", { length: 200 }),
    /** Markdown acotado de la etapa 1 (hasta 4.000 caracteres): "qué incluye y qué no". */
    description: text("description"),
    type: varchar("type", { length: 30 }).notNull(),
    categoryId: idColumn("category_id")
      .notNull()
      .references(() => productCategories.id),
    businessUnitId: idColumn("business_unit_id")
      .notNull()
      .references(() => businessUnits.id),
    basePrice: decimal("base_price", { precision: 12, scale: 2 }).notNull(),
    /** `21` o `10_5` (R7). */
    vatRate: varchar("vat_rate", { length: 10 }).notNull().default("21"),
    /** Código interno opcional. */
    sku: varchar("sku", { length: 40 }),
    /** Foto de la biblioteca de medios (solo con el módulo `cms`, R20). */
    imageMediaId: idColumn("image_media_id").references(() => mediaAssets.id),
    sellWeb: boolean("sell_web").notNull().default(false),
    sellPos: boolean("sell_pos").notNull().default(true),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("products_sku_unique").on(table.sku),
    index("products_category_idx").on(table.categoryId, table.position),
    index("products_business_unit_idx").on(table.businessUnitId),
    index("products_type_idx").on(table.type),
    index("products_name_idx").on(table.name),
    index("products_image_idx").on(table.imageMediaId),
  ],
);

/**
 * Variantes de un producto (talles, sabores; las modalidades de un paquete). Sin precio propio, usa el
 * del producto. `is_active` apaga una variante sin borrarla (un talle que se agotó).
 */
export const productVariants = mysqlTable(
  "product_variants",
  {
    id: primaryKeyColumn(),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    name: varchar("name", { length: 60 }).notNull(),
    price: decimal("price", { precision: 12, scale: 2 }),
    isActive: boolean("is_active").notNull().default(true),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [index("product_variants_product_idx").on(table.productId, table.position)],
);

/**
 * Historial de precios (R11): cada cambio del precio base, del precio de una variante y (desde CA4) de
 * una regla agrega una fila. Es informativo (las ventas guardan su propio precio) y **no se borra**
 * (`NO_DELETE_TABLES`). Quién lo hizo y cuándo: `created_by` y `created_at`.
 */
export const productPriceHistory = mysqlTable(
  "product_price_history",
  {
    id: primaryKeyColumn(),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    productVariantId: idColumn("product_variant_id").references(() => productVariants.id),
    priceRuleId: idColumn("price_rule_id").references((): AnyMySqlColumn => priceRules.id),
    /** `base`, `variant`, `rule_created`, `rule_updated` o `rule_archived`. */
    change: varchar("change", { length: 30 }).notNull(),
    /** Vacío: la variante pasó a usar el precio del producto (o se archivó una regla). */
    price: decimal("price", { precision: 12, scale: 2 }),
    /** Resumen legible: "Precio base", "Talle M", "Sábados y feriados · Sala cerrada". */
    summary: varchar("summary", { length: 250 }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    index("product_price_history_product_idx").on(table.productId, table.createdAt),
    index("product_price_history_variant_idx").on(table.productVariantId),
    index("product_price_history_rule_idx").on(table.priceRuleId),
  ],
);

/**
 * Grupos de un combo o de un paquete de evento (paso CA3): "Principal", "Bebida", "Animación". Cada grupo
 * pide elegir entre `min_choices` y `max_choices` de sus opciones; uno con una sola opción y 1 y 1 es
 * algo **incluido**.
 */
export const bundleGroups = mysqlTable(
  "bundle_groups",
  {
    id: primaryKeyColumn(),
    bundleProductId: idColumn("bundle_product_id")
      .notNull()
      .references(() => products.id),
    name: varchar("name", { length: 60 }).notNull(),
    minChoices: int("min_choices").notNull(),
    maxChoices: int("max_choices").notNull(),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [index("bundle_groups_product_idx").on(table.bundleProductId, table.position)],
);

/**
 * Opciones de un grupo: un producto del catálogo (y, si se fija, su variante; vacía, se elige al vender
 * o al entregar, como el talle de las medias), con su cantidad **por unidad** (combo), **por persona** o
 * **por evento** (paquete) y su recargo.
 */
export const bundleGroupOptions = mysqlTable(
  "bundle_group_options",
  {
    id: primaryKeyColumn(),
    bundleGroupId: idColumn("bundle_group_id")
      .notNull()
      .references(() => bundleGroups.id),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    productVariantId: idColumn("product_variant_id").references(() => productVariants.id),
    quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
    /** `per_unit`, `per_person` o `per_event`. */
    quantityBasis: varchar("quantity_basis", { length: 30 }).notNull(),
    surcharge: decimal("surcharge", { precision: 12, scale: 2 }).notNull().default("0.00"),
    isDefault: boolean("is_default").notNull().default(false),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("bundle_group_options_group_idx").on(table.bundleGroupId, table.position),
    index("bundle_group_options_product_idx").on(table.productId),
    index("bundle_group_options_variant_idx").on(table.productVariantId),
  ],
);
