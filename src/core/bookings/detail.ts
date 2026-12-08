import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { coverageFor } from "../consents/signatures";
import type { DbExecutor } from "../db/client";
import {
  bookingItems,
  bookingParticipants,
  bookings,
  customers,
  jumpProducts,
  locations,
  participants,
  products,
  productVariants,
  zones,
} from "../db/schema";
import { newId as newRowId } from "../ids";
import { bookingBalance } from "../sales/balance";
import { documentsOf } from "../sales/service";
import { paymentsOfBookings } from "./board";
import { loadBookables } from "./rules";
import {
  familyMembers,
  quoteSnapshotSchema,
  BOOKING_STATUS_LABELS,
  type BookingStatus,
} from "./service";
import { BookingError } from "./zones";

/**
 * El detalle de una reserva y lo que se le cambia sin tocar el dinero (plan de la etapa 4, paso RS6):
 * participantes y notas internas.
 */

/** Una reserva por su código, si es de una de las sedes permitidas (`null`: todas). */
export async function findBookingByCode(
  db: DbExecutor,
  code: string,
  locationIds: readonly string[] | null,
) {
  const [row] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.code, code.toUpperCase()))
    .limit(1);
  if (!row) return null;
  if (locationIds && !locationIds.includes(row.locationId)) return null;
  return row;
}

/** Lo mismo, pero falla con "No encontramos esa reserva" (y bloquea la fila para cambiarla). */
export async function requireBookingForUpdate(
  db: DbExecutor,
  code: string,
  locationIds: readonly string[] | null,
) {
  const [row] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.code, code.toUpperCase()))
    .limit(1)
    .for("update");
  if (!row || (locationIds && !locationIds.includes(row.locationId)))
    throw new BookingError("booking_not_found", "No encontramos esa reserva.");
  return row;
}

const EDITABLE: readonly string[] = ["pending_payment", "confirmed"];

/** Cambia quiénes saltan (de la familia del responsable). Solo en reservas no canceladas ni vencidas. */
export async function updateBookingParticipants(
  db: DbExecutor,
  booking: { id: string; status: string; customerId: string | null; persons: number },
  participantIds: readonly string[],
) {
  if (!EDITABLE.includes(booking.status))
    throw new BookingError("booking_closed", "La reserva está cancelada o vencida: no se cambia.");
  const ids = [...new Set(participantIds)];
  if (ids.length > booking.persons)
    throw new BookingError(
      "too_many_participants",
      `La reserva es para ${booking.persons} ${booking.persons === 1 ? "persona" : "personas"}.`,
    );
  await familyMembers(db, booking.customerId, ids);
  const current = await db
    .select()
    .from(bookingParticipants)
    .where(eq(bookingParticipants.bookingId, booking.id));
  const remove = current.filter((row) => !ids.includes(row.participantId)).map((row) => row.id);
  if (remove.length)
    await db.delete(bookingParticipants).where(inArray(bookingParticipants.id, remove));
  const add = ids.filter((id) => !current.some((row) => row.participantId === id));
  if (add.length)
    await db
      .insert(bookingParticipants)
      .values(
        add.map((participantId) => ({ id: newRowId(), bookingId: booking.id, participantId })),
      );
}

/** Las notas internas de la reserva (nunca se ven en la web). */
export async function updateBookingNotes(
  db: DbExecutor,
  booking: { id: string; status: string },
  notes: string | null,
) {
  if (!EDITABLE.includes(booking.status))
    throw new BookingError("booking_closed", "La reserva está cancelada o vencida: no se cambia.");
  await db.update(bookings).set({ notes }).where(eq(bookings.id, booking.id));
}

/** Todo lo que muestra el detalle de una reserva en el sistema interno. */
export async function getBookingDetail(db: DbExecutor, bookingId: string) {
  const [row] = await db
    .select({
      booking: bookings,
      locationName: locations.name,
      timezone: locations.timezone,
      customerFirstName: customers.firstName,
      customerLastName: customers.lastName,
      customerPhone: customers.phone,
    })
    .from(bookings)
    .innerJoin(locations, eq(locations.id, bookings.locationId))
    .leftJoin(customers, eq(customers.id, bookings.customerId))
    .where(eq(bookings.id, bookingId))
    .limit(1);
  if (!row) return null;
  const booking = row.booking;
  const [items, participantRows, documents, payments] = await Promise.all([
    db
      .select({
        id: bookingItems.id,
        productName: products.name,
        zoneName: zones.name,
        startsAt: bookingItems.startsAt,
        endsAt: bookingItems.endsAt,
        slotCount: bookingItems.slotCount,
        persons: bookingItems.persons,
        arrivalMinutes: jumpProducts.arrivalMinutes,
      })
      .from(bookingItems)
      .innerJoin(products, eq(products.id, bookingItems.productId))
      .innerJoin(zones, eq(zones.id, bookingItems.zoneId))
      .leftJoin(jumpProducts, eq(jumpProducts.productId, bookingItems.productId))
      // También los de una reserva cancelada: se sigue viendo qué era.
      .where(eq(bookingItems.bookingId, booking.id))
      .orderBy(asc(bookingItems.createdAt)),
    db
      .select({
        id: participants.id,
        firstName: participants.firstName,
        lastName: participants.lastName,
        birthDate: participants.birthDate,
      })
      .from(bookingParticipants)
      .innerJoin(participants, eq(participants.id, bookingParticipants.participantId))
      .where(and(eq(bookingParticipants.bookingId, booking.id), isNull(participants.archivedAt))),
    documentsOf(db, booking.id),
    paymentsOfBookings(db, [booking.id]),
  ]);
  const coverage = await coverageFor(
    db,
    participantRows.map((p) => p.id),
  );
  const balance = bookingBalance(documents, payments);
  // Productos: los de la venta vigente o, en una retenida, los de la foto del cálculo.
  const credited = new Set(
    documents.filter((d) => d.kind === "credit").map((d) => d.creditsSaleId),
  );
  // La venta vigente; en una cancelada, la última (ya acreditada), para que se vea qué era.
  const current =
    documents.filter((d) => d.kind === "sale" && !credited.has(d.id)).at(-1) ??
    documents.filter((d) => d.kind === "sale").at(-1);
  const snapshot = quoteSnapshotSchema.safeParse(booking.quoteSnapshot);
  const lines = current
    ? current.items.map((item) => ({
        name: item.productName,
        variantName: item.variantName,
        quantity: item.quantity,
        total: item.total,
      }))
    : snapshot.success
      ? snapshot.data.lines.map((line) => ({
          name: line.productName,
          variantName: line.variantName,
          quantity: line.quantity,
          total: line.total,
        }))
      : [];
  const arrivalMinutes = Math.max(0, ...items.map((item) => item.arrivalMinutes ?? 0));
  return {
    id: booking.id,
    code: booking.code,
    status: booking.status as BookingStatus,
    statusLabel: BOOKING_STATUS_LABELS[booking.status as BookingStatus] ?? booking.status,
    channel: booking.channel,
    locationId: booking.locationId,
    locationName: row.locationName,
    timeZone: row.timezone,
    startsAt: booking.startsAt,
    businessDate: booking.businessDate,
    heldUntil: booking.heldUntil,
    persons: booking.persons,
    notes: booking.notes,
    cancelReason: booking.cancelReason,
    cancelledAt: booking.cancelledAt,
    expiredAt: booking.expiredAt,
    reprogramCount: booking.reprogramCount,
    customerReprogramCount: booking.customerReprogramCount,
    customer: booking.customerId
      ? {
          id: booking.customerId,
          name: `${row.customerFirstName} ${row.customerLastName}`,
          phone: row.customerPhone,
        }
      : null,
    items,
    lines,
    arrivalMinutes,
    participants: participantRows.map((p) => ({ ...p, coverage: coverage[p.id] ?? null })),
    unnamed: Math.max(0, booking.persons - participantRows.length),
    documents,
    payments,
    balance,
  };
}

/** Los productos que se reservan en un canal: saltos y combos con salto, y adicionales con sus variantes. */
export async function listBookableProducts(db: DbExecutor, channel: "web" | "pos") {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      type: products.type,
      basePrice: products.basePrice,
      shortDescription: products.shortDescription,
      imageMediaId: products.imageMediaId,
      position: products.position,
    })
    .from(products)
    .where(
      and(
        isNull(products.archivedAt),
        inArray(products.type, ["timed_service", "combo", "resale"]),
        channel === "web" ? eq(products.sellWeb, true) : eq(products.sellPos, true),
      ),
    )
    .orderBy(asc(products.position), asc(products.name));
  const variants = rows.length
    ? await db
        .select({
          id: productVariants.id,
          productId: productVariants.productId,
          name: productVariants.name,
          price: productVariants.price,
        })
        .from(productVariants)
        .where(
          and(
            inArray(
              productVariants.productId,
              rows.map((r) => r.id),
            ),
            isNull(productVariants.archivedAt),
            eq(productVariants.isActive, true),
          ),
        )
        .orderBy(asc(productVariants.position))
    : [];
  return rows.map((row) => ({
    ...row,
    variants: variants.filter((v) => v.productId === row.id),
  }));
}

/**
 * Lo que se ofrece para reservar en un canal (A12): los saltos configurados y los combos con un salto
 * ("Qué"), y los adicionales (`resale`, como las medias) con sus variantes ("Medias y otros").
 */
export async function bookableCatalog(db: DbExecutor, channel: "web" | "pos") {
  const rows = await listBookableProducts(db, channel);
  const catalog = await loadBookables(
    db,
    rows.map((row) => row.id),
  );
  const jumps = rows.filter((row) => {
    const product = catalog.get(row.id);
    if (!product) return false;
    if (product.type === "timed_service") return product.jump !== null;
    if (product.type !== "combo") return false;
    const inner = product.groups
      .flatMap((g) => g.options)
      .filter((o) => catalog.get(o.productId)?.type === "timed_service");
    return inner.length === 1 && catalog.get(inner[0].productId)?.jump !== null;
  });
  const extras = rows.filter((row) => row.type === "resale");
  return { jumps, extras };
}
