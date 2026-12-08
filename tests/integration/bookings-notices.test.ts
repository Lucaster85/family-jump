import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import {
  cancelBooking,
  createBooking,
  REMINDER_JOB,
  reprogramBooking,
  runReminder,
  runSlotSync,
  whatsappNotice,
} from "../../src/core/bookings";
import { bookings, businessHours, jobs, notificationsLog } from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { logWhatsappNoticeAction } from "../../src/modules/bookings/actions/notice-actions";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makeStaff,
  makeZone,
} from "../helpers/factories";

// Avisos de una reserva (plan de la etapa 4, paso RS11): qué se encola, mueve y descarta.
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await setSetting("platform.modules", ["bookings"], null, db);
  clearSettingsCache();
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async () => true,
    }),
    getClientIp: async () => "127.0.0.1",
    getStaffSecret: () => "secreto",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

/** Un día a `days` de hoy, a una hora local de Argentina. */
function at(days: number, hour: number): Date {
  const local = new Date(Date.now() - 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, hour + 3),
  );
}

async function setup() {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { capacity: 20 });
  const jump = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, jump, zone);
  await runSlotSync(db, location);
  return { location, jump };
}

async function book(
  location: string,
  jump: string,
  customerId: string | null,
  startsAt: Date = at(3, 15),
) {
  const created = await withTransaction(
    (tx) =>
      createBooking(
        tx,
        {
          locationId: location,
          channel: "reception",
          customerId,
          startsAt,
          participantIds: [],
          lines: [{ productId: jump, quantity: 2 }],
        },
        { quoteCart },
      ),
    { db },
  );
  const [row] = await db.select().from(bookings).where(eq(bookings.id, created.id));
  return row;
}

const withEmail = () => makeCustomer(db, { email: "ana@ejemplo.com", phone: "11 5555 7788" });
const templates = async () =>
  (await db.select().from(notificationsLog)).map((row) => row.template).sort();
const reminders = () => db.select().from(jobs).where(eq(jobs.type, REMINDER_JOB));
const emailJobs = (template: string) =>
  db
    .select()
    .from(jobs)
    .where(eq(jobs.type, "email.send"))
    .then((rows) =>
      rows.filter((row) => (row.payload as { template: string }).template === template),
    );

describe("avisos", () => {
  it("al confirmar se encolan la confirmación y el recordatorio 24 horas antes", async () => {
    const { location, jump } = await setup();
    const booking = await book(location, jump, await withEmail());
    expect(await templates()).toEqual(["booking-confirmed"]);
    const [reminder] = await reminders();
    expect(reminder.runAt).toEqual(new Date(booking.startsAt.getTime() - 24 * 3_600_000));
    const [email] = await emailJobs("booking-confirmed");
    expect(email.payload).toMatchObject({
      to: "ana@ejemplo.com",
      data: { code: booking.code, time: "15:00", products: ["1 hora ×2"] },
    });
  });

  it("sin responsable no sale nada; si la transacción se corta, tampoco queda nada", async () => {
    const { location, jump } = await setup();
    await book(location, jump, null);
    expect(await templates()).toEqual([]);
    expect(await reminders()).toHaveLength(0);

    const customerId = await withEmail();
    await expect(
      withTransaction(
        async (tx) => {
          await createBooking(
            tx,
            {
              locationId: location,
              channel: "reception",
              customerId,
              startsAt: at(3, 16),
              participantIds: [],
              lines: [{ productId: jump, quantity: 1 }],
            },
            { quoteCart },
          );
          throw new Error("corte");
        },
        { db },
      ),
    ).rejects.toThrow("corte");
    expect(await templates()).toEqual([]);
    expect(await reminders()).toHaveLength(0);
  });

  it("reprogramar mueve el recordatorio y cancelar lo descarta", async () => {
    const { location, jump } = await setup();
    const booking = await book(location, jump, await withEmail());
    await withTransaction(
      (tx) => reprogramBooking(tx, booking, { startsAt: at(4, 17), by: "staff", quoteCart }),
      { db },
    );
    const [reminder] = await reminders();
    expect(await reminders()).toHaveLength(1);
    expect(reminder.runAt).toEqual(new Date(at(4, 17).getTime() - 24 * 3_600_000));
    expect(await templates()).toEqual(["booking-confirmed", "booking-reprogrammed"]);

    const [moved] = await db.select().from(bookings).where(eq(bookings.id, booking.id));
    await withTransaction((tx) => cancelBooking(tx, moved, { reason: "No vienen" }), { db });
    expect(await reminders()).toHaveLength(0);
    expect(await templates()).toContain("booking-cancelled");
  });

  it("el recordatorio verifica al correr y no sale dos veces", async () => {
    const { location, jump } = await setup();
    const booking = await book(location, jump, await withEmail());
    const [job] = await reminders();
    const run = (startsAt = booking.startsAt.toISOString()) =>
      runReminder(db, { jobId: job.id, bookingId: booking.id, startsAt });
    // A otra hora o ya sin confirmar, no sale.
    expect(await run(at(5, 15).toISOString())).toBe(false);
    await db.update(bookings).set({ status: "cancelled" }).where(eq(bookings.id, booking.id));
    expect(await run()).toBe(false);
    await db.update(bookings).set({ status: "confirmed" }).where(eq(bookings.id, booking.id));
    expect(await run()).toBe(true);
    expect(await run()).toBe(false);
    expect(await emailJobs("booking-reminder")).toHaveLength(1);
  });

  it("el WhatsApp se arma con el teléfono de la ficha y queda registrado", async () => {
    const { location, jump } = await setup();
    const booking = await book(location, jump, await withEmail());
    const notice = (await whatsappNotice(db, booking.id))!;
    expect(notice.url).toMatch(/^https:\/\/wa\.me\/5491155557788\?text=/);
    expect(notice.text).toContain(booking.code);
    expect(notice.text).toContain("Llegá 15 minutos antes.");

    const staffMemberId = await makeStaff(db, "reception");
    const operate = (locationId: string) => {
      session = {
        staffMemberId,
        userId: null,
        isSuperadmin: false,
        method: "pin",
        locationIds: [locationId],
        deviceId: null,
      };
    };
    expect(await logWhatsappNoticeAction({ code: booking.code })).toMatchObject({ ok: false });
    operate(newId());
    expect(await logWhatsappNoticeAction({ code: booking.code })).toMatchObject({ ok: false });
    operate(location);
    expect(await logWhatsappNoticeAction({ code: booking.code })).toMatchObject({ ok: true });
    const logged = await db
      .select()
      .from(notificationsLog)
      .where(and(eq(notificationsLog.channel, "whatsapp_link")));
    expect(logged).toEqual([
      expect.objectContaining({ recipient: "5491155557788", relatedId: booking.id }),
    ]);
  });
});
