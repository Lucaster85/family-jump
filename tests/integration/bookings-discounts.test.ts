import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { runSlotSync, setPaymentsReader } from "../../src/core/bookings";
import {
  actionApprovals,
  auditLog,
  bookings,
  businessHours,
  rolePermissions,
  roles,
  saleDiscounts,
  sales,
  staffPermissionGrants,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { hashToken, payloadHash } from "../../src/core/staff-auth";
import { setBookingDiscountAction } from "../../src/modules/bookings/actions/discount-actions";
import { createReceptionBookingAction } from "../../src/modules/bookings/actions/reception-actions";
import { grantExtraPermissionAction } from "../../src/modules/staff/actions/staff-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeJump,
  makeLocation,
  makeProduct,
  makePromotion,
  makeStaff,
  makeZone,
} from "../helpers/factories";

// Descuentos inmediatos con topes por rol y autorización con PIN (plan de la etapa 4, paso RS7).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let keys = 0;

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  clearSettingsCache();
  setPaymentsReader();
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
    getStaffSecret: () => "secreto-de-pruebas",
  });
});
afterAll(async () => {
  setActionRuntime();
  setPaymentsReader();
  await testDb.pool.end();
});

/** Un puesto del local con PIN: la persona que opera ahora. */
function operate(staffMemberId: string, locationId: string) {
  session = {
    staffMemberId,
    userId: null,
    isSuperadmin: false,
    method: "pin",
    locationIds: [locationId],
    deviceId: null,
  };
}

/** La aprobación que emite el PIN de `approver` para esta acción y estos datos (la emisión se prueba en la etapa 0). */
async function approvalBy(approver: string, action: string, payload: unknown) {
  const token = `tok-${newId()}`;
  await db.insert(actionApprovals).values({
    id: newId(),
    tokenHash: hashToken(token, "secreto-de-pruebas"),
    action,
    payloadHash: payloadHash(payload),
    kind: "authorize",
    operatorStaffMemberId: session?.staffMemberId ?? null,
    approverStaffMemberId: approver,
    deviceId: null,
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date(),
  });
  return token;
}

const TOMORROW_15 = (() => {
  const local = new Date(Date.now() - 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 18),
  );
})();

async function setup() {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { capacity: 60 });
  const jump = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, jump, zone);
  await runSlotSync(db, location);
  const staff = {
    reception: await makeStaff(db, "reception"),
    reception2: await makeStaff(db, "reception"),
    manager: await makeStaff(db, "manager"),
    admin: await makeStaff(db, "admin"),
  };
  return { location, jump, staff };
}

const input = (location: string, jump: string, discount: Record<string, unknown>) => ({
  locationId: location,
  channel: "reception" as const,
  customerId: null,
  startsAt: TOMORROW_15.toISOString(),
  lines: [{ productId: jump, quantity: 2 }],
  participantIds: [],
  notes: null,
  discounts: [
    { scope: "sale", lineIndex: null, kind: "percent", reason: "Cumpleaños", ...discount },
  ],
});

describe("topes por rol", () => {
  it("al desplegar, el tope por defecto queda en el rol: admin 100, encargado 30, recepción 10", async () => {
    const rows = await db
      .select({ key: roles.key, value: rolePermissions.value })
      .from(rolePermissions)
      .innerJoin(roles, eq(roles.id, rolePermissions.roleId))
      .where(eq(rolePermissions.permission, "bookings.discount"));
    expect(Object.fromEntries(rows.map((r) => [r.key, r.value]))).toEqual({
      admin: "100.00",
      manager: "30.00",
      reception: "10.00",
    });
  });

  it("recepción hace 10 % sola y 15 % con el PIN del encargado; queda quién autorizó", async () => {
    const { location, jump, staff } = await setup();
    operate(staff.reception, location);
    const ten = await createReceptionBookingAction(
      input(location, jump, { value: "10" }) as never,
      {
        idempotencyKey: `k${keys++}`,
      },
    );
    expect(ten).toMatchObject({ ok: true, data: { total: "18000.00" } });

    const fifteen = input(location, jump, { value: "15" });
    expect(
      await createReceptionBookingAction(fifteen as never, { idempotencyKey: `k${keys++}` }),
    ).toMatchObject({ ok: false, code: "approval_required" });
    const token = await approvalBy(staff.manager, "bookings.reception.create", fifteen);
    const approved = await createReceptionBookingAction(fifteen as never, {
      idempotencyKey: `k${keys++}`,
      approvalToken: token,
    });
    expect(approved).toMatchObject({ ok: true, data: { total: "17000.00" } });
    const code = (approved as { data: { code: string } }).data.code;
    const [booking] = await db.select().from(bookings).where(eq(bookings.code, code));
    const [sale] = await db.select().from(sales).where(eq(sales.bookingId, booking.id));
    const rows = await db.select().from(saleDiscounts).where(eq(saleDiscounts.saleId, sale.id));
    // Una sola línea (2 unidades): el descuento a toda la reserva va entero en ella.
    expect(rows.map((r) => [r.kind, r.amount, r.authorizedBy, r.reason])).toEqual([
      ["manual", "3000.00", staff.manager, "Cumpleaños"],
    ]);
    const audits = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, "booking.discount"), eq(auditLog.entityId, booking.id)));
    expect(audits[0]).toMatchObject({
      actorStaffMemberId: staff.reception,
      authorizedByStaffMemberId: staff.manager,
      reason: "Cumpleaños",
    });
    expect(audits[0].after).toMatchObject({ effectivePercent: 15, amount: "3000.00" });
  });

  it("el encargado no autoriza 50 %; el admin sí; otra persona de recepción tampoco alcanza", async () => {
    const { location, jump, staff } = await setup();
    operate(staff.reception, location);
    const half = input(location, jump, { value: "50" });
    for (const approver of [staff.manager, staff.reception2])
      expect(
        await createReceptionBookingAction(half as never, {
          idempotencyKey: `k${keys++}`,
          approvalToken: await approvalBy(approver, "bookings.reception.create", half),
        }),
      ).toMatchObject({ ok: false, code: "approval_insufficient" });
    expect(
      await createReceptionBookingAction(half as never, {
        idempotencyKey: `k${keys++}`,
        approvalToken: await approvalBy(staff.admin, "bookings.reception.create", half),
      }),
    ).toMatchObject({ ok: true, data: { total: "10000.00" } });
  });

  it("vale el mayor entre el rol y los permisos extra", async () => {
    const { location, jump, staff } = await setup();
    await db.insert(staffPermissionGrants).values({
      id: newId(),
      staffMemberId: staff.reception,
      permission: "bookings.discount",
      value: "20.00",
      reason: "Encargada de turno",
    });
    operate(staff.reception, location);
    expect(
      await createReceptionBookingAction(input(location, jump, { value: "15" }) as never, {
        idempotencyKey: `k${keys++}`,
      }),
    ).toMatchObject({ ok: true });
  });
});

describe("el tope se edita como cualquier permiso con valor (etapa 0)", () => {
  it("el admin le da a una persona de recepción un tope extra de 25 % y con eso hace 25 % sola", async () => {
    const { location, jump, staff } = await setup();
    session = {
      staffMemberId: staff.admin,
      userId: null,
      isSuperadmin: false,
      method: "password",
      locationIds: [location],
    };
    const granted = await grantExtraPermissionAction({
      staffMemberId: staff.reception,
      permission: "bookings.discount",
      value: 25,
      reason: "Encargada de los sábados",
    });
    expect(granted.ok).toBe(true);
    operate(staff.reception, location);
    expect(
      await createReceptionBookingAction(input(location, jump, { value: "25" }) as never, {
        idempotencyKey: `k${keys++}`,
      }),
    ).toMatchObject({ ok: true, data: { total: "15000.00" } });
  });
});

describe("un descuento después (setBookingDiscount)", () => {
  async function booked() {
    const ctx = await setup();
    operate(ctx.staff.manager, ctx.location);
    const created = await createReceptionBookingAction(
      { ...input(ctx.location, ctx.jump, {}), discounts: [] } as never,
      { idempotencyKey: `k${keys++}` },
    );
    if (!created.ok) throw new Error(created.message);
    return { ...ctx, code: created.data.code };
  }

  it("en una reserva sin cobros: nota de crédito de la venta y venta nueva con el descuento", async () => {
    const { code } = await booked();
    const result = await setBookingDiscountAction(
      {
        code,
        discount: {
          scope: "sale",
          lineIndex: null,
          kind: "percent",
          value: "20",
          reason: "Demora",
        },
      },
      { idempotencyKey: `k${keys++}` },
    );
    expect(result).toMatchObject({ ok: true, data: { total: "16000.00", saleNumber: 2 } });
    const docs = await db.select().from(sales);
    expect(docs.map((d) => [d.kind, d.total]).sort()).toEqual([
      ["credit", "-20000.00"],
      ["sale", "16000.00"],
      ["sale", "20000.00"],
    ]);
  });

  it("el encargado (30) no puede 50 % solo; una reserva ya pagada no se descuenta", async () => {
    const { code } = await booked();
    const discount = { scope: "sale", lineIndex: null, kind: "percent", value: "50", reason: "x" };
    expect(
      await setBookingDiscountAction({ code, discount } as never, { idempotencyKey: `k${keys++}` }),
    ).toMatchObject({ ok: false, code: "approval_required" });
    setPaymentsReader(async (_db, ids) =>
      ids.map((bookingId) => ({ bookingId, amount: "20000.00" })),
    );
    expect(
      await setBookingDiscountAction({ code, discount: { ...discount, value: "10" } } as never, {
        idempotencyKey: `k${keys++}`,
      }),
    ).toMatchObject({ ok: false, code: "booking_paid" });
  });

  it("pagada en parte: se descuenta hasta lo que falta cobrar y queda pagada", async () => {
    const { code } = await booked();
    // Pagó $ 10.000 de una reserva de $ 20.000 (por ejemplo, se la pasó a un día más caro).
    setPaymentsReader(async (_db, ids) =>
      ids.map((bookingId) => ({ bookingId, amount: "10000.00" })),
    );
    const set = (value: string) =>
      setBookingDiscountAction(
        {
          code,
          discount: { scope: "sale", lineIndex: null, kind: "amount", value, reason: "Cierre" },
        } as never,
        { idempotencyKey: `k${keys++}` },
      );
    const documents = () => db.select().from(sales);
    // El 50 % supera el tope del encargado; el admin lo hace solo.
    const [booking] = await db.select().from(bookings).where(eq(bookings.code, code));
    operate(await makeStaff(db, "admin"), booking.locationId);
    const over = await set("12000");
    expect(over).toMatchObject({ ok: false, code: "discount_over_pending" });
    if (!over.ok) expect(over.message).toMatch(/10\.000/);
    expect(await documents()).toHaveLength(1);

    expect(await set("10000")).toMatchObject({ ok: true, data: { total: "10000.00" } });
    expect((await documents()).map((doc) => [doc.kind, doc.total]).sort()).toEqual([
      ["credit", "-20000.00"],
      ["sale", "10000.00"],
      ["sale", "20000.00"],
    ]);
    // Ya no queda nada por cobrar.
    expect(await set("100")).toMatchObject({ ok: false, code: "booking_paid" });
  });

  it("con una promo 3x2 y 10 % a toda la reserva: $1.000 en cada una que se paga", async () => {
    const ctx = await setup();
    await makePromotion(db, [ctx.jump], { buyQuantity: 3, payQuantity: 2 });
    operate(ctx.staff.admin, ctx.location);
    const created = await createReceptionBookingAction(
      {
        ...input(ctx.location, ctx.jump, { value: "10" }),
        lines: [{ productId: ctx.jump, quantity: 3 }],
      } as never,
      { idempotencyKey: `k${keys++}` },
    );
    expect(created).toMatchObject({ ok: true, data: { total: "18000.00" } });
  });
});
