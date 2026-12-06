import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext } from "../../src/core/auth/authorize";
import {
  expireHolds,
  handlePaymentUpdate,
  runSlotSync,
  setPaymentProvider,
} from "../../src/core/bookings";
import { setCaptcha } from "../../src/core/captcha";
import { publishLegalVersion } from "../../src/core/consents";
import {
  bookings,
  businessHours,
  legalDocuments,
  legalDocumentVersions,
  paymentIntents,
  payments,
  sales,
  timeSlots,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { FakeCaptchaProvider } from "../../src/core/providers/captcha";
import { FakePaymentProvider } from "../../src/core/providers/payments";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  cancelWebHoldAction,
  getMyWebBookingAction,
  getWebAvailabilityAction,
  getWebBookingOptionsAction,
  holdWebBookingAction,
  quoteWebBookingAction,
  simulateFakePaymentAction,
} from "../../src/modules/bookings/actions/web-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import { makeCustomer, makeJump, makeLocation, makeProduct, makeZone } from "../helpers/factories";

// Reserva web: retención, límites, pago simulado y cobros (plan de la etapa 4, paso RS8).
const testDb = createTestDb();
const { db } = testDb;
let userId: string | null = null;
let ip = "200.1.1.1";
let fake: FakePaymentProvider;
let captcha: FakeCaptchaProvider;
let keys = 0;

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await setSetting("platform.modules", ["bookings"], null, db);
  clearSettingsCache();
  fake = new FakePaymentProvider("http://localhost:3000");
  FakePaymentProvider.reset();
  setPaymentProvider(fake);
  captcha = new FakeCaptchaProvider();
  setCaptcha(captcha);
  userId = null;
  ip = `200.1.1.${Math.floor(Math.random() * 200) + 1}`;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => null,
    getCustomerSession: async () =>
      userId ? { userId, name: "Ana", email: "ana@ejemplo.com" } : null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => ["bookings"].includes(key),
    }),
    getClientIp: async () => ip,
  });
});
afterAll(async () => {
  setActionRuntime();
  setPaymentProvider();
  setCaptcha();
  await testDb.pool.end();
});

/** Mañana a las 15 de Buenos Aires. */
const TOMORROW_15 = (() => {
  const local = new Date(Date.now() - 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 18),
  );
})();
const TOMORROW = new Date(TOMORROW_15.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

async function park(capacity = 60) {
  const location = await makeLocation(db, { name: "A Sede web" });
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { name: "Área principal", capacity });
  const jump = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, jump, zone);
  const socks = await makeProduct(db, { name: "Medias", type: "resale", basePrice: "3500.00" });
  await runSlotSync(db, location);
  return { location, zone, jump, socks };
}

/** Un cliente con cuenta y la ficha completa (entra con Google). */
async function customer() {
  const id = newId();
  await db
    .insert(users)
    .values({ id, name: "Ana", email: `ana${keys++}@ejemplo.com`, emailVerified: true });
  const customerId = await makeCustomer(db, { userId: id, source: "web" });
  return { userId: id, customerId };
}

const hold = (jump: string, over: Record<string, unknown> = {}) =>
  holdWebBookingAction({
    lines: [{ productId: jump, quantity: 2 }],
    startsAt: TOMORROW_15.toISOString(),
    participantIds: [],
    captchaToken: "ok-token",
    requestKey: `req-${keys++}-xxxxxxxx`,
    ...over,
  } as never);

describe("consultas públicas", () => {
  it("opciones, días, horas con «Quedan N» y totales: nunca reservas, nombres ni capacidad", async () => {
    const { jump, socks } = await park(8);
    const options = await getWebBookingOptionsAction({});
    expect(options).toMatchObject({
      ok: true,
      data: {
        jumps: [{ id: jump, name: "1 hora", priceText: "$ 10.000" }],
        extras: [{ id: socks }],
      },
    });
    const lines = [{ productId: jump, quantity: 2 }];
    const month = await getWebAvailabilityAction({ lines, month: TOMORROW.slice(0, 7) });
    expect(month.ok && month.data.days.find((d) => d.date === TOMORROW)?.status).toBe("free");
    const day = await getWebAvailabilityAction({ lines, date: TOMORROW });
    if (!day.ok) throw new Error(day.message);
    const at15 = day.data.hours.find((h) => h.time === "15:00")!;
    expect(at15).toEqual({
      value: TOMORROW_15.toISOString(),
      time: "15:00",
      status: "free",
      sellable: true,
      note: "Quedan 8",
    });
    expect(JSON.stringify(day.data)).not.toMatch(/capacity|occupied|customer|code/);
    const totals = await quoteWebBookingAction({ lines, hours: [TOMORROW_15.toISOString()] });
    expect(totals).toMatchObject({ ok: true, data: { totals: [{ total: "$ 20.000" }] } });
  });

  it("con el módulo apagado o el proveedor `none`, no hay reserva online", async () => {
    await park();
    setPaymentProvider(
      new (await import("../../src/core/providers/payments")).NonePaymentProvider(),
    );
    expect(await getWebBookingOptionsAction({})).toMatchObject({ ok: false, code: "unavailable" });
    setPaymentProvider(fake);
    await setSetting("platform.modules", [], null, db);
    clearSettingsCache();
    expect(await getWebBookingOptionsAction({})).toMatchObject({ ok: false, code: "unavailable" });
  });
});

describe("holdWebBooking", () => {
  it("retiene 2 personas y 2 medias: pendiente de pago, sin venta, con su intento y su checkout", async () => {
    const { jump, socks } = await park();
    ({ userId } = await customer());
    const result = await hold(jump, {
      lines: [
        { productId: jump, quantity: 2 },
        { productId: socks, quantity: 2 },
      ],
    });
    if (!result.ok) throw new Error(result.message);
    expect(result.data.checkoutUrl).toMatch(/\/reservar\/pago-simulado\/[0-9A-Z]{26}$/);
    const [booking] = await db.select().from(bookings);
    expect(booking).toMatchObject({ status: "pending_payment", channel: "web", persons: 2 });
    expect(await db.select().from(sales)).toHaveLength(0);
    const [intent] = await db.select().from(paymentIntents);
    expect(intent).toMatchObject({ status: "pending", amount: "27000.00", provider: "fake" });
    expect(intent.expiresAt.getTime()).toBe(booking.heldUntil!.getTime());
  });

  it("captcha, sin cuenta, datos incompletos y términos sin aceptar", async () => {
    const { jump } = await park();
    expect(await hold(jump)).toMatchObject({ ok: false, code: "unauthorized" });
    ({ userId } = await customer());
    expect(await hold(jump, { captchaToken: "mal" })).toMatchObject({
      ok: false,
      code: "captcha_failed",
    });
    const id = newId();
    await db
      .insert(users)
      .values({ id, name: "Sin ficha", email: "sin@ejemplo.com", emailVerified: true });
    userId = id;
    expect(await hold(jump)).toMatchObject({ ok: false, code: "profile_incomplete" });
    // Términos publicados que el cliente no aceptó (con el módulo de consentimientos).
    ({ userId } = await customer());
    const [terms] = await db
      .select()
      .from(legalDocuments)
      .where(eq(legalDocuments.kind, "web_terms"));
    await withTransaction(
      async (tx) => {
        await tx.insert(legalDocumentVersions).values({
          legalDocumentId: terms.id,
          versionNumber: 1,
          content: "Términos",
          status: "draft",
        });
        return publishLegalVersion(tx, {
          legalDocumentId: terms.id,
          requiresResign: true,
          changeNote: "",
          actor: { type: "system" },
          actorId: null,
          notifySigners: false,
        });
      },
      { db },
    );
    await setSetting("platform.modules", ["bookings", "consents"], null, db);
    clearSettingsCache();
    expect(await hold(jump)).toMatchObject({ ok: false, code: "terms_pending" });
  });

  it("hasta 2 retenciones activas por cliente; 21 personas no; el doble toque crea una sola", async () => {
    const { jump } = await park();
    ({ userId } = await customer());
    const requestKey = `req-dup-xxxxxxxx`;
    const [a, b] = await Promise.all([hold(jump, { requestKey }), hold(jump, { requestKey })]);
    expect(a.ok && b.ok).toBe(true);
    expect(await db.select().from(bookings)).toHaveLength(1);
    expect((await hold(jump)).ok).toBe(true);
    expect(await hold(jump)).toMatchObject({
      ok: false,
      code: "too_many_holds",
      message: "Ya tenés 2 reservas esperando el pago: pagá o soltá una antes de hacer otra.",
    });
    ({ userId } = await customer());
    expect(await hold(jump, { lines: [{ productId: jump, quantity: 21 }] })).toMatchObject({
      ok: false,
      code: "too_many_persons",
    });
    expect(await db.select().from(bookings)).toHaveLength(2);
  });

  it("5 intentos por cliente por hora y 10 por IP", async () => {
    const { jump } = await park();
    ({ userId } = await customer());
    for (let i = 0; i < 5; i++) await hold(jump, { captchaToken: "mal" });
    expect(await hold(jump)).toMatchObject({ ok: false, code: "rate_limited" });
    for (let i = 0; i < 5; i++) {
      ({ userId } = await customer());
      await hold(jump, { captchaToken: "mal" });
    }
    ({ userId } = await customer());
    expect(await hold(jump)).toMatchObject({ ok: false, code: "rate_limited" });
  });

  it("el cliente suelta su retención y se liberan los lugares", async () => {
    const { jump, zone } = await park();
    ({ userId } = await customer());
    await hold(jump);
    const [booking] = await db.select().from(bookings);
    expect((await cancelWebHoldAction({ code: booking.code })).ok).toBe(true);
    const [slot] = await db
      .select()
      .from(timeSlots)
      .where(and(eq(timeSlots.zoneId, zone), eq(timeSlots.startsAt, TOMORROW_15)));
    expect(slot.occupied).toBe(0);
    const [intent] = await db.select().from(paymentIntents);
    expect(intent.status).toBe("cancelled");
  });
});

describe("handlePaymentUpdate", () => {
  async function held(capacity = 60) {
    const ctx = await park(capacity);
    const owner = await customer();
    userId = owner.userId;
    const result = await hold(ctx.jump);
    if (!result.ok) throw new Error(result.message);
    const [intent] = await db.select().from(paymentIntents);
    return { ...ctx, ...owner, code: result.data.code, intent };
  }

  it("aprobado: venta y cobro agregados, reserva confirmada; repetido no hace nada", async () => {
    const { intent, code } = await held();
    expect(
      await simulateFakePaymentAction({ reference: intent.id, outcome: "approve" }),
    ).toMatchObject({
      ok: true,
      data: { code, outcome: "confirmed" },
    });
    const [booking] = await db.select().from(bookings);
    expect(booking.status).toBe("confirmed");
    const [sale] = await db.select().from(sales);
    expect(sale).toMatchObject({ kind: "sale", channel: "web", total: "20000.00" });
    const [payment] = await db.select().from(payments);
    expect(payment).toMatchObject({
      amount: "20000.00",
      method: "online",
      paymentIntentId: intent.id,
    });
    expect(await handlePaymentUpdate(db, intent.id)).toMatchObject({
      outcome: "already_processed",
    });
    expect(await db.select().from(payments)).toHaveLength(1);
    const view = await getMyWebBookingAction({ code });
    expect(view).toMatchObject({ ok: true, data: { status: "confirmed", balanceLabel: "Pagada" } });
  });

  it("rechazado: el intento queda rechazado y la reserva sigue retenida", async () => {
    const { intent } = await held();
    await simulateFakePaymentAction({ reference: intent.id, outcome: "reject" });
    const [booking] = await db.select().from(bookings);
    expect(booking.status).toBe("pending_payment");
    const [row] = await db.select().from(paymentIntents);
    expect(row.status).toBe("rejected");
  });

  it("un importe distinto del intento no confirma", async () => {
    const { intent } = await held();
    fake.decide(intent.id, "approved", "1.00");
    FakePaymentProvider.reset();
    fake.decide(intent.id, "approved", "1.00");
    await expect(handlePaymentUpdate(db, intent.id)).rejects.toMatchObject({
      code: "amount_mismatch",
    });
    expect(await db.select().from(payments)).toHaveLength(0);
  });

  it("sin pagar, a los 15 minutos se libera; el pago tardío con lugar se confirma", async () => {
    const { intent, zone } = await held();
    const later = new Date(Date.now() + 16 * 60_000);
    expect(await withTransaction((tx) => expireHolds(tx, later), { db })).toBe(1);
    const [expired] = await db.select().from(bookings);
    expect(expired.status).toBe("expired");
    expect((await db.select().from(paymentIntents))[0].status).toBe("expired");
    fake.decide(intent.id, "approved", intent.amount);
    expect(await handlePaymentUpdate(db, intent.id)).toMatchObject({ outcome: "confirmed" });
    const [slot] = await db
      .select()
      .from(timeSlots)
      .where(and(eq(timeSlots.zoneId, zone), eq(timeSlots.startsAt, TOMORROW_15)));
    expect(slot.occupied).toBe(2);
  });

  it("el pago tardío con la franja llena queda «a devolver»", async () => {
    const { intent, zone, code } = await held(2);
    const later = new Date(Date.now() + 16 * 60_000);
    await withTransaction((tx) => expireHolds(tx, later), { db });
    // Otro ocupa los dos lugares.
    await db
      .update(timeSlots)
      .set({ occupied: 2 })
      .where(and(eq(timeSlots.zoneId, zone), eq(timeSlots.startsAt, TOMORROW_15)));
    fake.decide(intent.id, "approved", intent.amount);
    expect(await handlePaymentUpdate(db, intent.id)).toMatchObject({ outcome: "late_refund" });
    const docs = await db.select().from(sales);
    expect(docs.map((d) => [d.kind, d.total, d.reason]).sort()).toEqual([
      ["credit", "-20000.00", "Sin lugar al llegar el pago"],
      ["sale", "20000.00", null],
    ]);
    const view = await getMyWebBookingAction({ code });
    expect(view).toMatchObject({
      ok: true,
      data: { status: "expired", balanceState: "to_refund", balanceLabel: "A devolver $ 20.000" },
    });
  });

  it("pertenencia: otro cliente no ve la reserva ni puede simular su pago", async () => {
    const { intent, code } = await held();
    ({ userId } = await customer());
    expect(await getMyWebBookingAction({ code })).toMatchObject({
      ok: false,
      code: "booking_not_found",
      message: "No encontramos esa reserva.",
    });
    expect(
      await simulateFakePaymentAction({ reference: intent.id, outcome: "approve" }),
    ).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });
});
