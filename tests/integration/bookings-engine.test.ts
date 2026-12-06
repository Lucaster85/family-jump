import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  checkOccupancy,
  createBooking,
  expireHolds,
  getDayAvailability,
  quoteSnapshotSchema,
  runSlotSync,
  type CreateBookingInput,
} from "../../src/core/bookings";
import { mergeParticipants } from "../../src/core/customers";
import {
  auditLog,
  bookingParticipants,
  bookings,
  bookingSlotAllocations,
  businessHours,
  numberSequences,
  sales,
  timeSlots,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { clearSettingsCache } from "../../src/core/settings";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeChild,
  makeCombo,
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makeZone,
} from "../helpers/factories";

// Motor de disponibilidad y de reserva (plan de la etapa 4, paso RS4).
const testDb = createTestDb();
const { db } = testDb;
const deps = { quoteCart };

beforeEach(async () => {
  await truncateAll(testDb);
  clearSettingsCache();
});
afterAll(async () => {
  await testDb.pool.end();
});

const NOW = new Date("2027-03-01T03:00:00Z"); // lunes 00:00 en Buenos Aires
const AT_15 = new Date("2027-03-03T18:00:00Z"); // miércoles 15:00
const AT_16 = new Date("2027-03-03T19:00:00Z");

/** Sede abierta de 10 a 20, "Área principal" (60) y "Kids Zone" (20), con sus franjas de la semana. */
async function park(capacity = 60) {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const main = await makeZone(db, location, { name: "Área principal", capacity });
  const kids = await makeZone(db, location, { name: "Kids Zone", capacity: 20 });
  await runSlotSync(db, location, { now: NOW, from: "2027-03-01", to: "2027-03-07" });
  const oneHour = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, oneHour, main);
  const twoHours = await makeProduct(db, { name: "2 horas", basePrice: "18000.00" });
  await makeJump(db, twoHours, main, { slotCount: 2 });
  const kidsJump = await makeProduct(db, { name: "Kids", basePrice: "8000.00" });
  await makeJump(db, kidsJump, kids, { minAge: 2, maxAge: 6 });
  return { location, main, kids, oneHour, twoHours, kidsJump };
}

const slotAt = async (zoneId: string, at: Date) => {
  const [row] = await db
    .select()
    .from(timeSlots)
    .where(and(eq(timeSlots.zoneId, zoneId), eq(timeSlots.startsAt, at)));
  return row;
};
const free = async (zoneId: string, at: Date) => {
  const slot = await slotAt(zoneId, at);
  return slot.capacity - slot.blockedSeats - slot.occupied;
};

function book(
  over: Partial<CreateBookingInput> & { locationId: string; lines: CreateBookingInput["lines"] },
) {
  return withTransaction(
    (tx) =>
      createBooking(
        tx,
        {
          channel: "reception",
          customerId: null,
          startsAt: AT_15,
          participantIds: [],
          now: NOW,
          ...over,
        },
        deps,
      ),
    { db },
  );
}

describe("createBooking", () => {
  it("4 personas a las 15 en Área principal dejan 56; queda confirmada con su venta", async () => {
    const { location, main, oneHour } = await park();
    const created = await book({
      locationId: location,
      lines: [{ productId: oneHour, quantity: 4 }],
    });
    expect(created).toMatchObject({ status: "confirmed", persons: 4, total: "40000.00" });
    expect(created.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(await free(main, AT_15)).toBe(56);
    const [sale] = await db.select().from(sales).where(eq(sales.bookingId, created.id));
    expect(sale).toMatchObject({ kind: "sale", total: "40000.00", channel: "pos" });
  });

  it("un «2 horas» ocupa las franjas de 15 y 16", async () => {
    const { location, main, twoHours } = await park();
    await book({ locationId: location, lines: [{ productId: twoHours, quantity: 3 }] });
    expect(await free(main, AT_15)).toBe(57);
    expect(await free(main, AT_16)).toBe(57);
  });

  it("un combo «Salto + medias» ocupa por su salto", async () => {
    const { location, main, oneHour } = await park();
    const socks = await makeProduct(db, { name: "Medias", type: "resale", basePrice: "3500.00" });
    const combo = await makeCombo(db, [oneHour, socks], {
      name: "Salto + medias",
      basePrice: "12000.00",
    });
    const created = await book({
      locationId: location,
      lines: [{ productId: combo, quantity: 2 }],
    });
    expect(created.persons).toBe(2);
    expect(await free(main, AT_15)).toBe(58);
  });

  it("un salto sin configurar da el error claro; un paquete de evento no se reserva", async () => {
    const { location } = await park();
    const raw = await makeProduct(db, { name: "Salto nuevo" });
    await expect(
      book({ locationId: location, lines: [{ productId: raw, quantity: 1 }] }),
    ).rejects.toThrow("Falta configurar el salto de «Salto nuevo».");
    const pkg = await makeProduct(db, { name: "Cumple", type: "event_package" });
    await expect(
      book({ locationId: location, lines: [{ productId: pkg, quantity: 1 }] }),
    ).rejects.toMatchObject({
      code: "event_package",
    });
  });

  it("participantes de otra familia no; los de la familia sí; la edad avisa en recepción y frena en la web", async () => {
    const { location, kidsJump } = await park();
    const mom = await makeCustomer(db);
    const lucia = await makeChild(db, mom, { firstName: "Lucía", birthDate: "2019-01-10" });
    const other = await makeChild(db, await makeCustomer(db));
    await expect(
      book({
        locationId: location,
        customerId: mom,
        participantIds: [other],
        lines: [{ productId: kidsJump, quantity: 1 }],
      }),
    ).rejects.toMatchObject({ code: "participant_not_in_family" });
    const created = await book({
      locationId: location,
      customerId: mom,
      participantIds: [lucia],
      lines: [{ productId: kidsJump, quantity: 1 }],
    });
    expect(created.ageWarnings).toEqual(["Lucía tiene 8 años; Kids Zone es de 2 a 6"]);
    expect(await db.select().from(bookingParticipants)).toHaveLength(1);
    await expect(
      book({
        locationId: location,
        channel: "web",
        hold: true,
        customerId: mom,
        participantIds: [lucia],
        lines: [{ productId: kidsJump, quantity: 1 }],
      }),
    ).rejects.toMatchObject({ code: "age_not_allowed" });
  });

  it("una retenida web no crea venta y su foto del cálculo coincide con quoteCart", async () => {
    const { location, oneHour } = await park();
    const customer = await makeCustomer(db);
    const created = await book({
      locationId: location,
      channel: "web",
      hold: true,
      customerId: customer,
      lines: [{ productId: oneHour, quantity: 2 }],
    });
    expect(created.status).toBe("pending_payment");
    expect(created.heldUntil?.toISOString()).toBe(
      new Date(NOW.getTime() + 15 * 60_000).toISOString(),
    );
    expect(await db.select().from(sales)).toHaveLength(0);
    const [row] = await db.select().from(bookings).where(eq(bookings.id, created.id));
    const snapshot = quoteSnapshotSchema.parse(row.quoteSnapshot);
    const fresh = await quoteCart(db, {
      lines: [{ productId: oneHour, quantity: 2, useAt: AT_15 }],
      locationId: location,
      purchasedAt: NOW,
      channel: "web",
    });
    expect({ ...snapshot, manual: undefined }).toEqual({ ...fresh, manual: undefined });
  });

  it("cortada a propósito después de ocupar: no queda ocupación, venta ni número", async () => {
    const { location, main, oneHour } = await park();
    await expect(
      withTransaction(
        async (tx) => {
          await createBooking(
            tx,
            {
              locationId: location,
              channel: "reception",
              customerId: null,
              startsAt: AT_15,
              participantIds: [],
              now: NOW,
              lines: [{ productId: oneHour, quantity: 4 }],
            },
            deps,
          );
          throw new Error("corte a propósito");
        },
        { db },
      ),
    ).rejects.toThrow("corte a propósito");
    expect(await free(main, AT_15)).toBe(60);
    expect(await db.select().from(bookings)).toHaveLength(0);
    expect(await db.select().from(bookingSlotAllocations)).toHaveLength(0);
    expect(await db.select().from(sales)).toHaveLength(0);
    expect(await db.select().from(numberSequences)).toHaveLength(0);
  });
});

describe("concurrencia contra MySQL", () => {
  it("dos reservas a la vez por el último lugar: una sola entra; la otra recibe el error de lugar", async () => {
    const { location, main, oneHour } = await park(1);
    const results = await Promise.allSettled([
      book({ locationId: location, lines: [{ productId: oneHour, quantity: 1 }] }),
      book({ locationId: location, lines: [{ productId: oneHour, quantity: 1 }] }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "no_room" });
    expect((rejected.reason as Error).message).toBe(
      "Ya no quedan lugares a las 15:00 en Área principal: está completo.",
    );
    expect(await free(main, AT_15)).toBe(0);
  });

  it("20 reservas en paralelo por 10 lugares: entran 10", async () => {
    const { location, main, oneHour } = await park(10);
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        book({ locationId: location, lines: [{ productId: oneHour, quantity: 1 }] }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(10);
    expect((await slotAt(main, AT_15)).occupied).toBe(10);
    expect(await db.select().from(bookings)).toHaveLength(10);
  });

  it("dos reservas que se cruzan en franjas de orden inverso no se traban", async () => {
    const { location, main, kids, oneHour, kidsJump } = await park();
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) =>
        book({
          locationId: location,
          lines:
            i % 2 === 0
              ? [
                  { productId: oneHour, quantity: 1 },
                  { productId: kidsJump, quantity: 1 },
                ]
              : [
                  { productId: kidsJump, quantity: 1 },
                  { productId: oneHour, quantity: 1 },
                ],
        }),
      ),
    );
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
    expect((await slotAt(main, AT_15)).occupied).toBe(6);
    expect((await slotAt(kids, AT_15)).occupied).toBe(6);
  });
});

describe("retenciones y control", () => {
  async function holdLast() {
    const ctx = await park(1);
    const customer = await makeCustomer(db);
    const held = await book({
      locationId: ctx.location,
      channel: "web",
      hold: true,
      customerId: customer,
      lines: [{ productId: ctx.oneHour, quantity: 1 }],
    });
    return { ...ctx, held };
  }

  it("una retenida vencida deja de contar sin esperar la tarea (al consultar y al reservar)", async () => {
    const { location, main, oneHour, held } = await holdLast();
    const later = new Date(NOW.getTime() + 16 * 60_000);
    const day = await getDayAvailability(db, {
      locationId: location,
      lines: [{ productId: oneHour, quantity: 1 }],
      channel: "reception",
      date: "2027-03-03",
      now: later,
    });
    expect(day.hours.find((h) => h.startsAt.getTime() === AT_15.getTime())).toMatchObject({
      sellable: true,
      free: 1,
    });
    await book({ locationId: location, lines: [{ productId: oneHour, quantity: 1 }], now: later });
    const [row] = await db.select().from(bookings).where(eq(bookings.id, held.id));
    expect(row).toMatchObject({ status: "expired" });
    expect((await slotAt(main, AT_15)).occupied).toBe(1);
  });

  it("la tarea de cada minuto vence las retenidas pasadas y libera sus franjas", async () => {
    const { main, held } = await holdLast();
    expect(
      await withTransaction((tx) => expireHolds(tx, new Date(NOW.getTime() + 10 * 60_000)), { db }),
    ).toBe(0);
    expect(
      await withTransaction((tx) => expireHolds(tx, new Date(NOW.getTime() + 16 * 60_000)), { db }),
    ).toBe(1);
    const [row] = await db.select().from(bookings).where(eq(bookings.id, held.id));
    expect(row.status).toBe("expired");
    expect((await slotAt(main, AT_15)).occupied).toBe(0);
    expect(await db.select().from(bookingSlotAllocations)).toHaveLength(0);
  });

  it("check_occupancy corrige un contador desfasado y lo registra", async () => {
    const { location, main, oneHour } = await park();
    await book({ locationId: location, lines: [{ productId: oneHour, quantity: 4 }] });
    const slot = await slotAt(main, AT_15);
    await db.update(timeSlots).set({ occupied: 9 }).where(eq(timeSlots.id, slot.id));
    const ghost = await slotAt(main, AT_16);
    await db.update(timeSlots).set({ occupied: 2 }).where(eq(timeSlots.id, ghost.id));
    const result = await withTransaction((tx) => checkOccupancy(tx), { db });
    expect(result.corrected.sort((a, b) => a.after - b.after)).toEqual([
      { slotId: ghost.id, before: 2, after: 0 },
      { slotId: slot.id, before: 9, after: 4 },
    ]);
    expect((await slotAt(main, AT_15)).occupied).toBe(4);
    const [entry] = await db.select().from(auditLog);
    expect(entry.action).toBe("time_slots.occupancy_corrected");
  });
});

describe("base y fusión", () => {
  it("la clave foránea de las firmas y la de las ventas a la reserva existen", async () => {
    const [rows] = await testDb.pool.query(
      "SELECT TABLE_NAME AS t FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'bookings' ORDER BY TABLE_NAME",
    );
    expect((rows as { t: string }[]).map((r) => r.t)).toEqual(
      expect.arrayContaining(["consent_signatures", "sales"]),
    );
  });

  it("fusión con los dos chicos en la misma reserva: queda una sola fila del que sobrevive", async () => {
    const { location, oneHour } = await park();
    const mom = await makeCustomer(db);
    const a = await makeChild(db, mom, { firstName: "Tomás" });
    const b = await makeChild(db, mom, { firstName: "Tomas" });
    const created = await book({
      locationId: location,
      customerId: mom,
      participantIds: [a, b],
      lines: [{ productId: oneHour, quantity: 2 }],
    });
    await withTransaction(
      (tx) => mergeParticipants(tx, { survivorId: a, discardedId: b, actor: { type: "system" } }),
      { db },
    );
    const rows = await db
      .select()
      .from(bookingParticipants)
      .where(eq(bookingParticipants.bookingId, created.id));
    expect(rows.map((r) => r.participantId)).toEqual([a]);
  });
});
