import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import {
  bookableCatalog,
  createBooking,
  listMyBookings,
  runSlotSync,
  setPaymentProvider,
} from "../../src/core/bookings";
import {
  actionApprovals,
  auditLog,
  bookingParticipants,
  businessHours,
  products,
  productVariants,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { FakePaymentProvider } from "../../src/core/providers/payments";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { hashToken, payloadHash } from "../../src/core/staff-auth";
import { updateMyBookingParticipantsAction } from "../../src/modules/bookings/actions/portal-actions";
import { getWebBookingOptionsAction } from "../../src/modules/bookings/actions/web-actions";
import {
  quickSetVariantActiveAction,
  quickSetWebSaleAction,
} from "../../src/modules/catalog/actions/web-sale-actions";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeChild,
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makeStaff,
  makeZone,
} from "../helpers/factories";

// "Mis reservas" y la pausa rápida de la venta web (plan de la etapa 4, paso RS9).
const testDb = createTestDb();
const { db } = testDb;
let userId: string | null = null;
let session: StaffSession | null = null;

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await setSetting("platform.modules", ["bookings"], null, db);
  clearSettingsCache();
  setPaymentProvider(new FakePaymentProvider());
  userId = null;
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => (userId ? { userId, name: "x", email: "x@x.com" } : null),
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => key === "bookings",
    }),
    getClientIp: async () => "200.2.2.2",
    getStaffSecret: () => "secreto",
  });
});
afterAll(async () => {
  setActionRuntime();
  setPaymentProvider();
  await testDb.pool.end();
});

const TOMORROW_15 = (() => {
  const local = new Date(Date.now() - 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 18),
  );
})();

async function setup() {
  const location = await makeLocation(db, { name: "A Sede" });
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { capacity: 60 });
  const jump = await makeProduct(db, { name: "1 hora" });
  await makeJump(db, jump, zone);
  await runSlotSync(db, location);
  return { location, jump };
}

async function customerWithAccount() {
  const id = newId();
  await db
    .insert(users)
    .values({ id, name: "Ana", email: `${id}@ejemplo.com`, emailVerified: true });
  const customer = await makeCustomer(db, { userId: id, source: "web" });
  return { userId: id, customer };
}

async function bookFor(location: string, jump: string, customer: string, startsAt = TOMORROW_15) {
  return withTransaction(
    (tx) =>
      createBooking(
        tx,
        {
          locationId: location,
          channel: "reception",
          customerId: customer,
          startsAt,
          participantIds: [],
          lines: [{ productId: jump, quantity: 2 }],
        },
        { quoteCart },
      ),
    { db },
  );
}

describe("Mis reservas (pertenencia)", () => {
  it("el cliente ve solo sus reservas y cambia los chicos de una próxima; un código ajeno no", async () => {
    const { location, jump } = await setup();
    const ana = await customerWithAccount();
    const otro = await customerWithAccount();
    const kid = await makeChild(db, ana.customer);
    const mine = await bookFor(location, jump, ana.customer);
    const theirs = await bookFor(location, jump, otro.customer);
    const list = await listMyBookings(db, ana.customer);
    expect(list.upcoming.map((b) => b.code)).toEqual([mine.code]);

    userId = ana.userId;
    expect(
      await updateMyBookingParticipantsAction({ code: mine.code, participantIds: [kid] }),
    ).toEqual({ ok: true, data: undefined });
    expect(await db.select().from(bookingParticipants)).toHaveLength(1);
    expect(
      await updateMyBookingParticipantsAction({ code: theirs.code, participantIds: [] }),
    ).toMatchObject({
      ok: false,
      code: "booking_not_found",
      message: "No encontramos esa reserva.",
    });
    // Un chico de otra familia, no.
    const foreignKid = await makeChild(db, otro.customer);
    expect(
      await updateMyBookingParticipantsAction({ code: mine.code, participantIds: [foreignKid] }),
    ).toMatchObject({ ok: false, code: "participant_not_in_family" });
    // Sin sesión, nada.
    userId = null;
    expect(
      await updateMyBookingParticipantsAction({ code: mine.code, participantIds: [] }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });
});

describe("venta web", () => {
  async function station(roleKey: string, location: string) {
    session = {
      staffMemberId: await makeStaff(db, roleKey),
      userId: null,
      isSuperadmin: false,
      method: "pin",
      locationIds: [location],
      deviceId: null,
    };
  }

  async function approvalBy(approver: string, action: string, payload: unknown) {
    const token = `tok-${newId()}`;
    await db.insert(actionApprovals).values({
      id: newId(),
      tokenHash: hashToken(token, "secreto"),
      action,
      payloadHash: payloadHash(payload),
      kind: "confirm",
      operatorStaffMemberId: session?.staffMemberId ?? null,
      approverStaffMemberId: approver,
      deviceId: null,
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });
    return token;
  }

  it("siempre pide el PIN; el encargado pausa las medias y desaparecen de la reserva online; queda en la auditoría", async () => {
    const { location } = await setup();
    const socks = await makeProduct(db, { name: "Medias", type: "resale" });
    await station("manager", location);
    const payload = { productId: socks, sellWeb: false };
    expect(await quickSetWebSaleAction(payload)).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    const manager = session!.staffMemberId!;
    expect(
      await quickSetWebSaleAction(payload, {
        approvalToken: await approvalBy(manager, "catalog.webSale.product", payload),
      }),
    ).toEqual({ ok: true, data: undefined });
    const [row] = await db.select().from(products).where(eq(products.id, socks));
    expect(row.sellWeb).toBe(false);
    const options = await getWebBookingOptionsAction({});
    expect(options.ok && options.data.extras.map((p) => p.id)).toEqual([]);
    const [entry] = await db.select().from(auditLog);
    expect(entry).toMatchObject({ action: "catalog.web_sale_paused", actorStaffMemberId: manager });
  });

  it("el PIN de alguien sin el permiso (recepción) no sirve", async () => {
    const { location } = await setup();
    const socks = await makeProduct(db, { name: "Medias", type: "resale" });
    await station("reception", location);
    const payload = { productId: socks, sellWeb: false };
    expect(
      await quickSetWebSaleAction(payload, {
        approvalToken: await approvalBy(
          session!.staffMemberId!,
          "catalog.webSale.product",
          payload,
        ),
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });

  it("apagar el talle L: recepción ya no lo ofrece", async () => {
    const { location } = await setup();
    const socks = await makeProduct(db, { name: "Medias", type: "resale" });
    const sizes: string[] = [];
    for (const [position, name] of ["S", "M", "L"].entries()) {
      const id = newId();
      sizes.push(id);
      await db.insert(productVariants).values({ id, productId: socks, name, position });
    }
    await station("manager", location);
    const payload = { productId: socks, variantId: sizes[2], isActive: false };
    expect(
      (
        await quickSetVariantActiveAction(payload, {
          approvalToken: await approvalBy(
            session!.staffMemberId!,
            "catalog.webSale.variant",
            payload,
          ),
        })
      ).ok,
    ).toBe(true);
    const { extras } = await bookableCatalog(db, "pos");
    expect(extras.find((p) => p.id === socks)?.variants.map((v) => v.name)).toEqual(["S", "M"]);
  });
});
