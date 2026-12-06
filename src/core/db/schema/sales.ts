import {
  boolean,
  date,
  decimal,
  index,
  int,
  mysqlTable,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { auditColumns, dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";
import { bookings } from "./bookings";
import { businessUnits, products, productVariants } from "./catalog";
import { customers, organizations } from "./customers";
import { locations } from "./locations";
import { promotions } from "./pricing";

/**
 * Ventas como un **libro contable** (plan de la etapa 4, paso RS3; tarea 5.1 adelantada; punto 9 de 2.3).
 * Una venta, sus líneas, sus descuentos y un cobro **nunca se modifican ni se borran**: lo que cambia se
 * corrige con un documento opuesto (una **nota de crédito** interna, `kind = credit`). El usuario de base
 * de la app solo puede leer y agregar (`APPEND_ONLY_TABLES`). El estado de una venta no se guarda: se
 * calcula con sus documentos y sus cobros.
 */

/** Numeración correlativa y sin huecos (tabla técnica): `sale` y `credit`. */
export const numberSequences = mysqlTable(
  "number_sequences",
  {
    id: primaryKeyColumn(),
    scope: varchar("scope", { length: 60 }).notNull(),
    lastNumber: int("last_number").notNull().default(0),
    updatedAt: dateTimeColumn("updated_at")
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [uniqueIndex("number_sequences_scope_unique").on(table.scope)],
);

/** Ventas y notas de crédito internas. Los totales se fijan al crear el documento. */
export const sales = mysqlTable(
  "sales",
  {
    id: primaryKeyColumn(),
    /** `sale` o `credit`. */
    kind: varchar("kind", { length: 30 }).notNull(),
    /** Correlativo por tipo de documento. */
    number: int("number").notNull(),
    /** En una nota de crédito, la venta que acredita (una sola vez). */
    creditsSaleId: idColumn("credits_sale_id").references((): AnyMySqlColumn => sales.id),
    /** Motivo de la nota de crédito. */
    reason: varchar("reason", { length: 200 }),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    /** La reserva (clave foránea desde RS4). */
    bookingId: idColumn("booking_id").references((): AnyMySqlColumn => bookings.id),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    /** `booking` en esta etapa. */
    context: varchar("context", { length: 30 }).notNull(),
    /** `web` o `pos`. */
    channel: varchar("channel", { length: 30 }).notNull(),
    /** El cliente tal como era al vender: no se mueve al fusionar fichas. */
    customerId: idColumn("customer_id").references(() => customers.id),
    organizationId: idColumn("organization_id").references(() => organizations.id),
    listTotal: decimal("list_total", { precision: 12, scale: 2 }).notNull(),
    discountTotal: decimal("discount_total", { precision: 12, scale: 2 }).notNull(),
    total: decimal("total", { precision: 12, scale: 2 }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("sales_kind_number_unique").on(table.kind, table.number),
    uniqueIndex("sales_credits_sale_unique").on(table.creditsSaleId),
    index("sales_business_date_idx").on(table.businessDate),
    index("sales_booking_idx").on(table.bookingId),
    index("sales_customer_idx").on(table.customerId),
    index("sales_location_idx").on(table.locationId),
    index("sales_organization_idx").on(table.organizationId),
  ],
);

/**
 * Líneas de un documento con la **foto del momento** (nombre, unidad de negocio, IVA, precio de lista,
 * de dónde salió el precio). Los componentes de un combo son líneas hijas con total cero. Una línea no
 * se anula: se acredita; la entrega de las medias la registra el bloque A en su propia tabla.
 */
export const saleItems = mysqlTable(
  "sale_items",
  {
    id: primaryKeyColumn(),
    saleId: idColumn("sale_id")
      .notNull()
      .references(() => sales.id),
    parentItemId: idColumn("parent_item_id").references((): AnyMySqlColumn => saleItems.id),
    /** En una nota de crédito, la línea que acredita. */
    creditsItemId: idColumn("credits_item_id").references((): AnyMySqlColumn => saleItems.id),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    productVariantId: idColumn("product_variant_id").references(() => productVariants.id),
    productName: varchar("product_name", { length: 120 }).notNull(),
    variantName: varchar("variant_name", { length: 60 }),
    businessUnitId: idColumn("business_unit_id")
      .notNull()
      .references(() => businessUnits.id),
    vatRate: varchar("vat_rate", { length: 10 }).notNull(),
    /** Siempre positiva. */
    quantity: int("quantity").notNull(),
    unitListPrice: decimal("unit_list_price", { precision: 12, scale: 2 }).notNull(),
    listTotal: decimal("list_total", { precision: 12, scale: 2 }).notNull(),
    discountTotal: decimal("discount_total", { precision: 12, scale: 2 }).notNull(),
    total: decimal("total", { precision: 12, scale: 2 }).notNull(),
    /** `rule`, `variant`, `base` o `component`. */
    priceSource: varchar("price_source", { length: 30 }).notNull(),
    priceRuleName: varchar("price_rule_name", { length: 60 }),
    useAt: dateTimeColumn("use_at"),
    ...auditColumns(),
  },
  (table) => [
    index("sale_items_sale_idx").on(table.saleId),
    index("sale_items_parent_idx").on(table.parentItemId),
    index("sale_items_credits_idx").on(table.creditsItemId),
    index("sale_items_product_idx").on(table.productId),
    index("sale_items_variant_idx").on(table.productVariantId),
    index("sale_items_business_unit_idx").on(table.businessUnitId),
  ],
);

/** Descuentos de una línea: promociones y descuentos manuales (positivos en una venta). */
export const saleDiscounts = mysqlTable(
  "sale_discounts",
  {
    id: primaryKeyColumn(),
    saleId: idColumn("sale_id")
      .notNull()
      .references(() => sales.id),
    saleItemId: idColumn("sale_item_id")
      .notNull()
      .references(() => saleItems.id),
    /** `promotion` o `manual`. */
    kind: varchar("kind", { length: 30 }).notNull(),
    promotionId: idColumn("promotion_id").references(() => promotions.id),
    label: varchar("label", { length: 80 }).notNull(),
    percent: decimal("percent", { precision: 5, scale: 2 }),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    /** `item` o `sale`. */
    scope: varchar("scope", { length: 30 }).notNull(),
    /** Las partes de un descuento por reserva comparten grupo. */
    discountGroup: idColumn("discount_group"),
    reason: varchar("reason", { length: 200 }),
    /** La persona del personal que autorizó (sin clave foránea, como los actores). */
    authorizedBy: idColumn("authorized_by"),
    ...auditColumns(),
  },
  (table) => [
    index("sale_discounts_sale_idx").on(table.saleId),
    index("sale_discounts_item_idx").on(table.saleItemId),
    index("sale_discounts_promotion_idx").on(table.promotionId),
  ],
);

/**
 * Intentos de pago (paso RS8, A8): cambian de estado (`pending`, `approved`, `rejected`, `cancelled`,
 * `expired`) y **no son movimientos de dinero** (`NO_DELETE_TABLES`). Su identificador es la referencia
 * propia que se le pasa al proveedor.
 */
export const paymentIntents = mysqlTable(
  "payment_intents",
  {
    id: primaryKeyColumn(),
    bookingId: idColumn("booking_id")
      .notNull()
      .references(() => bookings.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    /** `fake` en esta etapa; la etapa 5 suma `mercadopago`. */
    provider: varchar("provider", { length: 30 }).notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    providerPaymentId: varchar("provider_payment_id", { length: 100 }),
    checkoutUrl: varchar("checkout_url", { length: 500 }),
    /** = `held_until` de la reserva. */
    expiresAt: dateTimeColumn("expires_at").notNull(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("payment_intents_provider_payment_unique").on(
      table.provider,
      table.providerPaymentId,
    ),
    index("payment_intents_booking_idx").on(table.bookingId),
    index("payment_intents_status_idx").on(table.status),
  ],
);

/**
 * Cobros (paso RS8): **solo se agregan** (`APPEND_ONLY_TABLES`). Un cobro aprobado agrega su fila; la
 * etapa 5 registra una devolución como un cobro negativo que apunta al original.
 */
export const payments = mysqlTable(
  "payments",
  {
    id: primaryKeyColumn(),
    saleId: idColumn("sale_id")
      .notNull()
      .references(() => sales.id),
    bookingId: idColumn("booking_id").references(() => bookings.id),
    /** Único: un intento aprobado se cobra una sola vez. */
    paymentIntentId: idColumn("payment_intent_id").references(() => paymentIntents.id),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    isDeposit: boolean("is_deposit").notNull().default(false),
    /** `online` en esta etapa. */
    method: varchar("method", { length: 30 }).notNull(),
    provider: varchar("provider", { length: 30 }),
    providerPaymentId: varchar("provider_payment_id", { length: 100 }),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    paidAt: dateTimeColumn("paid_at").notNull(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("payments_intent_unique").on(table.paymentIntentId),
    index("payments_sale_idx").on(table.saleId),
    index("payments_booking_idx").on(table.bookingId),
  ],
);
