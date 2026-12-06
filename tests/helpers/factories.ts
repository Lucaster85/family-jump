import { eq } from "drizzle-orm";
import { SEED_BUSINESS_UNITS } from "../../src/core/catalog/fixed-ids";
import type { DbExecutor } from "../../src/core/db/client";
import {
  bookingItems,
  bookings,
  bookingSlotAllocations,
  bundleGroupOptions,
  bundleGroups,
  customerParticipants,
  customers,
  jumpProducts,
  participants,
  promotionProducts,
  promotions,
  locations,
  productCategories,
  products,
  roles,
  slotTemplates,
  staffMembers,
  zones,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";

/**
 * Fábricas de datos de prueba. Cada tabla nueva suma la suya acá, con valores válidos por defecto
 * y la posibilidad de pisar lo que importe en cada prueba. Nunca llevan datos reales.
 */
export function actorId(): string {
  return newId();
}

let sequence = 0;
const next = () => ++sequence;

/** Una sede activa inventada. */
export async function makeLocation(
  db: DbExecutor,
  over: Partial<typeof locations.$inferInsert> = {},
) {
  const id = newId();
  await db.insert(locations).values({ id, name: `Sede de prueba ${next()}`, ...over });
  return id;
}

/** Una persona del personal con un rol de sistema. */
export async function makeStaff(db: DbExecutor, roleKey: string) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  return id;
}

/** Una zona ("Área principal", 60 lugares, recambio 10). */
export async function makeZone(
  db: DbExecutor,
  locationId: string,
  over: Partial<typeof zones.$inferInsert> = {},
) {
  const id = newId();
  await db.insert(zones).values({
    id,
    locationId,
    name: `Zona ${next()}`,
    capacity: 60,
    turnoverMinutes: 10,
    position: next(),
    ...over,
  });
  return id;
}

/** Una regla de aforo de una zona. */
export async function makeSlotTemplate(
  db: DbExecutor,
  zoneId: string,
  over: Partial<typeof slotTemplates.$inferInsert> = {},
) {
  const id = newId();
  await db.insert(slotTemplates).values({
    id,
    zoneId,
    name: `Regla ${next()}`,
    capacity: 80,
    position: next(),
    ...over,
  });
  return id;
}

/** Una categoría para colgar productos. */
export async function makeCategory(db: DbExecutor) {
  const id = newId();
  await db.insert(productCategories).values({ id, name: `Categoría ${next()}`, position: next() });
  return id;
}

/** Un producto (por defecto, un salto de $10.000 que se vende en la web y en el local). */
export async function makeProduct(
  db: DbExecutor,
  over: Partial<typeof products.$inferInsert> = {},
) {
  const id = newId();
  const categoryId = over.categoryId ?? (await makeCategory(db));
  await db.insert(products).values({
    id,
    name: `Producto ${next()}`,
    type: "timed_service",
    categoryId,
    businessUnitId: SEED_BUSINESS_UNITS[0].id,
    basePrice: "10000.00",
    sellWeb: true,
    sellPos: true,
    position: next(),
    ...over,
  });
  return id;
}

/** La configuración de salto de un producto. */
export async function makeJump(
  db: DbExecutor,
  productId: string,
  zoneId: string,
  over: Partial<typeof jumpProducts.$inferInsert> = {},
) {
  const id = newId();
  await db
    .insert(jumpProducts)
    .values({ id, productId, zoneId, arrivalMinutes: 15, slotCount: 1, ...over });
  return id;
}

/** Un cliente inventado ("Ana Prueba"), cargado en recepción. */
export async function makeCustomer(
  db: DbExecutor,
  over: Partial<typeof customers.$inferInsert> = {},
) {
  const id = newId();
  await db
    .insert(customers)
    .values({ id, firstName: "Ana", lastName: `Prueba ${next()}`, source: "reception", ...over });
  return id;
}

/** Un chico de la familia de un cliente. */
export async function makeChild(
  db: DbExecutor,
  customerId: string,
  over: Partial<typeof participants.$inferInsert> = {},
) {
  const id = newId();
  await db.insert(participants).values({
    id,
    firstName: "Chico",
    lastName: `Prueba ${next()}`,
    birthDate: "2020-05-01",
    ...over,
  });
  await db
    .insert(customerParticipants)
    .values({ id: newId(), customerId, participantId: id, relationship: "parent" });
  return id;
}

/** Una promoción automática N por M (2x1 por defecto) para unos productos, todos los días. */
export async function makePromotion(
  db: DbExecutor,
  productIds: readonly string[],
  over: Partial<typeof promotions.$inferInsert> = {},
) {
  const id = newId();
  await db.insert(promotions).values({
    id,
    name: `2x1 ${next()}`,
    type: "n_for_m",
    buyQuantity: 2,
    payQuantity: 1,
    position: next(),
    ...over,
  });
  for (const productId of productIds)
    await db.insert(promotionProducts).values({ id: newId(), promotionId: id, productId });
  return id;
}

/** Un combo con un grupo fijo por cada producto (una unidad incluida de cada uno). */
export async function makeCombo(
  db: DbExecutor,
  includes: readonly string[],
  over: Partial<typeof products.$inferInsert> = {},
) {
  const combo = await makeProduct(db, { type: "combo", name: "Combo", ...over });
  for (const [index, productId] of includes.entries()) {
    const group = newId();
    await db.insert(bundleGroups).values({
      id: group,
      bundleProductId: combo,
      name: `Grupo ${index + 1}`,
      minChoices: 1,
      maxChoices: 1,
      position: index + 1,
    });
    await db.insert(bundleGroupOptions).values({
      id: newId(),
      bundleGroupId: group,
      productId,
      quantity: "1",
      quantityBasis: "per_unit",
      surcharge: "0",
      isDefault: true,
      position: 1,
    });
  }
  return combo;
}

/** Una reserva confirmada mínima (sin franjas), para colgarle ventas en las pruebas. */
export async function makeBooking(
  db: DbExecutor,
  locationId: string,
  over: Partial<typeof bookings.$inferInsert> = {},
) {
  const id = newId();
  await db.insert(bookings).values({
    id,
    code: `T${String(next()).padStart(7, "0")}`.slice(0, 8),
    locationId,
    channel: "reception",
    status: "confirmed",
    startsAt: new Date("2027-03-03T18:00:00Z"),
    businessDate: "2027-03-03",
    persons: 1,
    ...over,
  });
  return id;
}

/** Ocupa a mano una franja con una reserva (solo para pruebas: en la app lo hace `capacity.ts`). */
export async function occupySlotWithBooking(
  db: DbExecutor,
  params: {
    locationId: string;
    zoneId: string;
    productId: string;
    slot: { id: string; startsAt: Date };
    persons: number;
  },
) {
  const bookingId = await makeBooking(db, params.locationId, { startsAt: params.slot.startsAt });
  const itemId = newId();
  await db.insert(bookingItems).values({
    id: itemId,
    bookingId,
    productId: params.productId,
    zoneId: params.zoneId,
    startsAt: params.slot.startsAt,
    endsAt: new Date(params.slot.startsAt.getTime() + 3_600_000),
    slotCount: 1,
    persons: params.persons,
  });
  await db
    .insert(bookingSlotAllocations)
    .values({
      id: newId(),
      bookingItemId: itemId,
      timeSlotId: params.slot.id,
      persons: params.persons,
    });
  return bookingId;
}
