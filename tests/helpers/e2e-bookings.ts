import { drizzle } from "drizzle-orm/mysql2";
import { and, eq } from "drizzle-orm";
import mysql from "mysql2/promise";
import { expireHolds } from "../../src/core/bookings/service";
import { runSlotSync } from "../../src/core/bookings/sync";
import { createSale } from "../../src/core/sales/service";
import { businessDate, nowUtc } from "../../src/core/dates";
import {
  bookingItems,
  bookings,
  bookingSlotAllocations,
  businessHours,
  customers,
  payments,
  products,
  productVariants,
  staffMemberLocations,
  staffMembers,
  timeSlots,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { addDays } from "../../src/core/pricing/week-map";
import {
  makeBooking,
  makeChild,
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makeStaff,
  makeZone,
} from "./factories";
import { hashPin } from "../../src/core/staff-auth/pin";
import { parseTestDatabaseUrl } from "./test-database";

/**
 * Datos de reservas para las pruebas de punta a punta (en e2e no corre el worker): una sede propia
 * abierta de 10 a 20, "Área principal" (60) con un salto de 1 hora y sus franjas de hoy a una semana.
 * Opcionalmente, una reserva ya cargada a las 15 de mañana. Todo inventado.
 */
export async function seedBookingPark(options: {
  name: string;
  occupy?: number;
  family?: string;
  socks?: boolean;
}) {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  const db = drizzle(connection) as never as Parameters<typeof makeLocation>[0];
  try {
    const location = await makeLocation(db, { name: options.name });
    for (let weekday = 1; weekday <= 7; weekday++)
      await db.insert(businessHours).values({
        id: newId(),
        locationId: location,
        weekday,
        opensAt: "10:00",
        closesAt: "20:00",
      });
    const zone = await makeZone(db, location, { name: "Área principal", capacity: 60 });
    const product = await makeProduct(db, { name: `Salto ${options.name}` });
    await makeJump(db, product, zone);
    const today = businessDate(nowUtc(), "America/Argentina/Buenos_Aires");
    const tomorrow = addDays(today, 1);
    await runSlotSync(db as never, location, { from: today, to: addDays(today, 7) });
    if (options.occupy) {
      const [slot] = await db
        .select()
        .from(timeSlots)
        .where(and(eq(timeSlots.zoneId, zone), eq(timeSlots.businessDate, tomorrow)))
        .orderBy(timeSlots.startsAt)
        .limit(6)
        .then((rows) => rows.slice(5));
      const bookingId = newId();
      await db.insert(bookings).values({
        id: bookingId,
        code: `E2E${String(Date.now()).slice(-5)}`.replace(/[01]/g, "7").slice(0, 8),
        locationId: location,
        channel: "reception",
        status: "confirmed",
        startsAt: slot.startsAt,
        businessDate: tomorrow,
        persons: options.occupy,
      });
      const itemId = newId();
      await db.insert(bookingItems).values({
        id: itemId,
        bookingId,
        productId: product,
        zoneId: zone,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        slotCount: 1,
        persons: options.occupy,
      });
      await db.insert(bookingSlotAllocations).values({
        id: newId(),
        bookingItemId: itemId,
        timeSlotId: slot.id,
        persons: options.occupy,
      });
      await db.update(timeSlots).set({ occupied: options.occupy }).where(eq(timeSlots.id, slot.id));
    }
    let family: { customer: string; kids: string[]; socks: string } | null = null;
    if (options.family) {
      const customer = await makeCustomer(db, { firstName: "Ana", lastName: options.family });
      const kids = [
        await makeChild(db, customer, { firstName: "Lucía", lastName: options.family }),
        await makeChild(db, customer, { firstName: "Tomás", lastName: options.family }),
      ];
      const socks = await makeProduct(db, {
        name: `Medias ${options.family}`,
        type: "resale",
        basePrice: "3500.00",
      });
      for (const [position, name] of ["S", "M", "L"].entries())
        await db
          .insert(productVariants)
          .values({ id: newId(), productId: socks, name, position: position + 1 });
      family = { customer, kids, socks };
    }
    let socks: string | null = null;
    if (options.socks)
      socks = await makeProduct(db, {
        name: `Medias ${options.name}`,
        type: "resale",
        basePrice: "3500.00",
      });
    return { location, zone, product, today, tomorrow, family, socks };
  } finally {
    await connection.end();
  }
}

/** Personal con PIN para un puesto de una sede (recepción y encargado), inventado. */
export async function seedStationStaff(locationId: string, tag: string) {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  const db = drizzle(connection) as never as Parameters<typeof makeLocation>[0];
  try {
    const make = async (roleKey: string, firstName: string, pin: string) => {
      const id = await makeStaff(db, roleKey);
      await db
        .update(staffMembers)
        .set({ firstName, lastName: tag, pinHash: await hashPin(pin) })
        .where(eq(staffMembers.id, id));
      await db.insert(staffMemberLocations).values({ staffMemberId: id, locationId });
      return id;
    };
    return {
      reception: await make("reception", "Ana", "2468"),
      manager: await make("manager", "Beto", "7391"),
    };
  } finally {
    await connection.end();
  }
}

/** Vence las retenidas como si ya hubieran pasado los minutos (en e2e no corre el worker). */
export async function expireHoldsAfter(minutes: number) {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  const db = drizzle(connection) as never as Parameters<typeof expireHolds>[0];
  try {
    return await expireHolds(db, new Date(Date.now() + minutes * 60_000));
  } finally {
    await connection.end();
  }
}

/**
 * Una reserva confirmada de mañana a las 15 para el cliente con ese email (cargada a mano: en e2e no se
 * pasa por la recepción). Devuelve su código.
 */
export async function seedCustomerBooking(
  email: string,
  park: { location: string; zone: string; product: string; tomorrow: string },
) {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  const db = drizzle(connection) as never as Parameters<typeof makeLocation>[0];
  try {
    const [customer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.emailNormalized, email.toLowerCase()));
    const startsAt = new Date(`${park.tomorrow}T18:00:00Z`);
    const code = `M${String(Date.now()).slice(-7)}`.replace(/[01]/g, "7");
    const bookingId = await makeBooking(db, park.location, {
      code,
      customerId: customer.id,
      startsAt,
      businessDate: park.tomorrow,
      persons: 2,
    });
    await db.insert(bookingItems).values({
      id: newId(),
      bookingId,
      productId: park.product,
      zoneId: park.zone,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 3_600_000),
      slotCount: 1,
      persons: 2,
    });
    return code;
  } finally {
    await connection.end();
  }
}

/**
 * Deja una reserva de `seedCustomerBooking` con su venta de $ 20.000 y cobrada, como si se hubiera pagado
 * en la web (para probar los cambios sin pasar por el pago).
 */
export async function seedPaidSale(
  code: string,
  park: { location: string; product: string; today: string },
) {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  const db = drizzle(connection) as never as Parameters<typeof makeLocation>[0];
  try {
    const [booking] = await db.select().from(bookings).where(eq(bookings.code, code));
    const [product] = await db.select().from(products).where(eq(products.id, park.product));
    const sale = await createSale(
      db,
      {
        locationId: park.location,
        bookingId: booking.id,
        context: "booking",
        channel: "web",
        customerId: booking.customerId,
        organizationId: null,
      },
      [
        {
          productId: product.id,
          productVariantId: null,
          productName: product.name,
          variantName: null,
          businessUnitId: product.businessUnitId,
          vatRate: product.vatRate,
          quantity: 2,
          unitListPrice: "10000.00",
          listTotal: "20000.00",
          discountTotal: "0.00",
          total: "20000.00",
          priceSource: "base",
          priceRuleName: null,
          useAt: booking.startsAt,
          discounts: [],
          children: [],
        },
      ],
    );
    await db.insert(payments).values({
      id: newId(),
      saleId: sale.id,
      bookingId: booking.id,
      amount: sale.total,
      method: "online",
      businessDate: park.today,
      paidAt: new Date(),
    });
  } finally {
    await connection.end();
  }
}

/**
 * `count` reservas confirmadas de un día (a las 15, 16, …), con sus lugares ocupados y su venta. Devuelve
 * sus códigos.
 */
export async function seedConfirmedBookings(
  park: { location: string; zone: string; product: string; today: string },
  date: string,
  count: number,
) {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  const db = drizzle(connection) as never as Parameters<typeof makeLocation>[0];
  const codes: string[] = [];
  try {
    for (let index = 0; index < count; index++) {
      const startsAt = new Date(`${date}T${18 + index}:00:00Z`);
      const code = `C${String(Date.now()).slice(-6)}${index + 2}`.replace(/[01]/g, "7");
      const bookingId = await makeBooking(db, park.location, {
        code,
        startsAt,
        businessDate: date,
        persons: 2,
      });
      const itemId = newId();
      await db.insert(bookingItems).values({
        id: itemId,
        bookingId,
        productId: park.product,
        zoneId: park.zone,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3_600_000),
        slotCount: 1,
        persons: 2,
      });
      const [slot] = await db
        .select()
        .from(timeSlots)
        .where(and(eq(timeSlots.zoneId, park.zone), eq(timeSlots.startsAt, startsAt)));
      await db.insert(bookingSlotAllocations).values({
        id: newId(),
        bookingItemId: itemId,
        timeSlotId: slot.id,
        persons: 2,
      });
      await db.update(timeSlots).set({ occupied: 2 }).where(eq(timeSlots.id, slot.id));
      codes.push(code);
    }
  } finally {
    await connection.end();
  }
  for (const code of codes) await seedPaidSale(code, park);
  return codes;
}
