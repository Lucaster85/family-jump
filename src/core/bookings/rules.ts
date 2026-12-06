import { and, eq, inArray, isNull } from "drizzle-orm";
import { ageOn } from "../dates";
import type { DbExecutor } from "../db/client";
import { bundleGroupOptions, bundleGroups, jumpProducts, products, zones } from "../db/schema";
import {
  BundleError,
  resolveBundleSelection,
  type BundleGroupData,
  type QuantityBasis,
} from "../pricing/bundles";
import { BookingError } from "./zones";

/**
 * Qué se puede reservar y cuánto aforo ocupa (plan de la etapa 4, A12 y A14; sección 4.3).
 *
 * - **Saltos** (`timed_service`) con su configuración: ocupan su zona.
 * - **Combos con un salto adentro** (punto 5 de 2.3): ocupan según ese salto.
 * - **Adicionales** (`resale`, como las medias): no ocupan aforo.
 * - Un salto sin configurar no se vende; los paquetes de evento esperan al bloque E.
 */

export interface JumpFacts {
  productId: string;
  zoneId: string;
  zoneName: string;
  slotCount: number;
  personsPerUnit: number;
  requiresConsent: boolean;
  arrivalMinutes: number;
  minAge: number | null;
  maxAge: number | null;
}

export interface BookableProduct {
  id: string;
  name: string;
  type: string;
  sellWeb: boolean;
  sellPos: boolean;
  archived: boolean;
  /** Configuración de salto (solo `timed_service` configurados). */
  jump: JumpFacts | null;
  /** Grupos del combo. */
  groups: BundleGroupData[];
}

export interface BookingLineInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  /** Lo elegido en cada grupo de un combo. */
  selections?: Record<string, string[]>;
}

/** Lo que una línea ocupa de aforo. */
export interface LineNeed {
  lineIndex: number;
  /** El producto de la línea (el salto o el combo). */
  productId: string;
  productName: string;
  /** El salto que ocupa (él mismo o el de adentro del combo). */
  jump: JumpFacts;
  persons: number;
}

export type BookingChannel = "web" | "reception" | "phone";
export const BOOKING_CHANNELS = ["web", "reception", "phone"] as const;

/** Canal de venta del cálculo de precio: la web o el local. */
export const saleChannelOf = (channel: BookingChannel) => (channel === "web" ? "web" : "pos");

/**
 * Las necesidades de aforo de una reserva. Falla con un mensaje claro si una línea no se puede reservar.
 * Al menos una línea tiene que ocupar aforo (un salto o un combo con salto).
 */
export function resolveLineNeeds(
  lines: readonly BookingLineInput[],
  catalog: ReadonlyMap<string, BookableProduct>,
  channel: BookingChannel,
): LineNeed[] {
  const needs: LineNeed[] = [];
  lines.forEach((line, index) => {
    const product = catalog.get(line.productId);
    if (!product || product.archived)
      throw new BookingError("product_not_found", "Uno de los productos ya no se vende.");
    const sold = channel === "web" ? product.sellWeb : product.sellPos;
    if (!sold)
      throw new BookingError(
        "not_sold_on_channel",
        channel === "web"
          ? `«${product.name}» no se vende por la web.`
          : `«${product.name}» no se vende en el local.`,
      );
    if (!Number.isInteger(line.quantity) || line.quantity < 1)
      throw new BookingError("invalid_quantity", "La cantidad tiene que ser al menos 1.");
    if (product.type === "event_package")
      throw new BookingError(
        "event_package",
        `«${product.name}» es un paquete de evento: se reserva como evento.`,
      );
    if (product.type === "timed_service") {
      if (!product.jump)
        throw new BookingError(
          "jump_not_configured",
          `Falta configurar el salto de «${product.name}».`,
        );
      needs.push({
        lineIndex: index,
        productId: product.id,
        productName: product.name,
        jump: product.jump,
        persons: line.quantity * product.jump.personsPerUnit,
      });
      return;
    }
    if (product.type === "combo") {
      let components;
      try {
        components = resolveBundleSelection({
          groups: product.groups,
          selections: line.selections,
          units: line.quantity,
        }).components;
      } catch (error) {
        if (error instanceof BundleError) throw new BookingError("invalid_option", error.message);
        throw error;
      }
      const jumps = components.filter((c) => catalog.get(c.productId)?.type === "timed_service");
      if (jumps.length === 0)
        throw new BookingError(
          "combo_without_jump",
          `«${product.name}» no lleva un salto: no se reserva.`,
        );
      if (jumps.length > 1)
        throw new BookingError("one_jump_per_combo", "Un combo puede incluir un solo salto.");
      const inner = catalog.get(jumps[0].productId)!;
      if (!inner.jump)
        throw new BookingError(
          "jump_not_configured",
          `Falta configurar el salto de «${inner.name}».`,
        );
      needs.push({
        lineIndex: index,
        productId: product.id,
        productName: product.name,
        jump: inner.jump,
        persons: Math.round(Number(jumps[0].quantity)) * inner.jump.personsPerUnit,
      });
      return;
    }
    // Adicionales (`resale`): no ocupan aforo.
  });
  if (needs.length === 0)
    throw new BookingError("no_jump", "Elegí al menos un salto o un combo con salto.");
  return needs;
}

/** "Lucía tiene 8 años; Kids Zone es de 2 a 6". */
function ageText(name: string, age: number, need: LineNeed): string {
  const { minAge, maxAge, zoneName } = need.jump;
  const range =
    minAge !== null && maxAge !== null
      ? `de ${minAge} a ${maxAge}`
      : minAge !== null
        ? `desde ${minAge} años`
        : `hasta ${maxAge} años`;
  return `${name} tiene ${age} años; ${zoneName} es ${range}`;
}

/**
 * Edades (A14): si el chico tiene fecha de nacimiento y **todos** los saltos de la reserva tienen edades,
 * tiene que entrar en alguno. Devuelve los avisos ("Lucía tiene 8 años; Kids Zone es de 2 a 6"); la web
 * los usa para frenar y recepción, para avisar y dejar seguir.
 */
export function ageWarnings(
  needs: readonly LineNeed[],
  children: readonly { firstName: string; birthDate: string | null }[],
  visitDate: string,
): string[] {
  const limited = needs.filter((n) => n.jump.minAge !== null || n.jump.maxAge !== null);
  if (limited.length === 0 || limited.length < needs.length) return [];
  const warnings: string[] = [];
  for (const child of children) {
    if (!child.birthDate) continue;
    const age = ageOn(child.birthDate, visitDate);
    const fits = limited.some(
      (n) =>
        (n.jump.minAge === null || age >= n.jump.minAge) &&
        (n.jump.maxAge === null || age <= n.jump.maxAge),
    );
    if (!fits) warnings.push(ageText(child.firstName, age, limited[0]));
  }
  return warnings;
}

/** Lee lo que hace falta para reservar los productos (y lo que va adentro de los combos). */
export async function loadBookables(
  db: DbExecutor,
  productIds: readonly string[],
): Promise<Map<string, BookableProduct>> {
  const ids = [...new Set(productIds)];
  if (ids.length === 0) return new Map();
  const groupRows = await db
    .select()
    .from(bundleGroups)
    .where(and(inArray(bundleGroups.bundleProductId, ids), isNull(bundleGroups.archivedAt)));
  const optionRows = groupRows.length
    ? await db
        .select()
        .from(bundleGroupOptions)
        .where(
          and(
            inArray(
              bundleGroupOptions.bundleGroupId,
              groupRows.map((g) => g.id),
            ),
            isNull(bundleGroupOptions.archivedAt),
          ),
        )
    : [];
  const allIds = [...new Set([...ids, ...optionRows.map((o) => o.productId)])];
  const [productRows, jumpRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, allIds)),
    db
      .select({ jump: jumpProducts, zoneName: zones.name, zoneArchived: zones.archivedAt })
      .from(jumpProducts)
      .innerJoin(zones, eq(zones.id, jumpProducts.zoneId))
      .where(inArray(jumpProducts.productId, allIds)),
  ]);
  const catalog = new Map<string, BookableProduct>();
  for (const row of productRows) {
    const jumpRow = jumpRows.find((j) => j.jump.productId === row.id && !j.zoneArchived);
    catalog.set(row.id, {
      id: row.id,
      name: row.name,
      type: row.type,
      sellWeb: row.sellWeb,
      sellPos: row.sellPos,
      archived: row.archivedAt !== null,
      jump:
        row.type === "timed_service" && jumpRow
          ? {
              productId: row.id,
              zoneId: jumpRow.jump.zoneId,
              zoneName: jumpRow.zoneName,
              slotCount: jumpRow.jump.slotCount,
              personsPerUnit: jumpRow.jump.personsPerUnit,
              requiresConsent: jumpRow.jump.requiresConsent,
              arrivalMinutes: jumpRow.jump.arrivalMinutes,
              minAge: jumpRow.jump.minAge,
              maxAge: jumpRow.jump.maxAge,
            }
          : null,
      groups: groupRows
        .filter((g) => g.bundleProductId === row.id)
        .sort((a, b) => a.position - b.position)
        .map((g) => ({
          id: g.id,
          name: g.name,
          minChoices: g.minChoices,
          maxChoices: g.maxChoices,
          options: optionRows
            .filter((o) => o.bundleGroupId === g.id)
            .sort((a, b) => a.position - b.position)
            .map((o) => ({
              id: o.id,
              productId: o.productId,
              productVariantId: o.productVariantId,
              quantity: o.quantity,
              quantityBasis: o.quantityBasis as QuantityBasis,
              surcharge: o.surcharge,
              isDefault: o.isDefault,
            })),
        })),
    });
  }
  return catalog;
}
