import { eq } from "drizzle-orm";
import { SEED_BUSINESS_UNITS } from "../../src/core/catalog/fixed-ids";
import type { DbExecutor } from "../../src/core/db/client";
import {
  jumpProducts,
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
