import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { coverageFor, processSignatureImage, recordSignature } from "../../src/core/consents";
import { mergeCustomers, searchCustomers } from "../../src/core/customers";
import {
  auditLog,
  billingProfiles,
  consentSignatures,
  customerParticipants,
  customers,
  legalDocuments,
  participants,
  roles,
  staffMembers,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  publishLegalVersionAction,
  saveLegalDraftAction,
} from "../../src/modules/consents/actions/legal-actions";
import { createCustomerAction } from "../../src/modules/customers/actions/customer-actions";
import {
  mergeCustomersAction,
  mergeParticipantsAction,
  mergePreviewAction,
} from "../../src/modules/customers/actions/merge-actions";
import { saveBillingProfileAction } from "../../src/modules/customers/actions/organization-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;

async function as(roleKey: string, method: "password" | "pin" = "password") {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  session = {
    staffMemberId: id,
    userId: method === "pin" ? null : newId(),
    isSuperadmin: false,
    method,
    locationIds: [],
    deviceId: method === "pin" ? newId() : null,
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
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
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

let n = 0;
const key = () => `mg-${Date.now()}-${n++}`;

async function family(over: Record<string, unknown>, kids: { name: string; birth?: string }[]) {
  const result = await createCustomerAction(
    {
      customer: {
        firstName: "Ana",
        lastName: "Pérez",
        documentType: "dni",
        documentNumber: "",
        phone: "",
        email: "",
        birthDate: "",
        notes: "",
        ...over,
      },
      selfJumper: false,
      children: kids.map((kid) => ({
        participant: {
          firstName: kid.name,
          lastName: "Pérez",
          birthDate: kid.birth ?? "2019-12-02",
          documentType: "dni",
          documentNumber: "",
          notes: "",
        },
        relationship: "parent",
      })),
    },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

const kidsOf = async (customerId: string) =>
  (
    await db
      .select({ id: customerParticipants.participantId })
      .from(customerParticipants)
      .where(eq(customerParticipants.customerId, customerId))
  ).map((row) => row.id);

async function waiver() {
  const [doc] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.kind, "jump_waiver"));
  await saveLegalDraftAction({ id: doc.id, content: "Deslinde" });
  const result = await publishLegalVersionAction(
    { id: doc.id, requiresResign: true, changeNote: "" },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.versionId;
}

async function sign(customerId: string, versionId: string, participantIds: string[]) {
  const stroke = Buffer.from(
    `<svg width="600" height="200"><path d="M20 100 C 120 10, 220 190, 580 100" stroke="black" stroke-width="6" fill="none"/></svg>`,
  );
  const png = await sharp({
    create: { width: 600, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: stroke }])
    .png()
    .toBuffer();
  const image = await processSignatureImage(png.toString("base64"));
  await withTransaction(
    (tx) =>
      recordSignature(tx, {
        customerId,
        versionId,
        participantIds,
        signerDocument: { documentType: "dni", documentNumber: String(20_000_000 + n++) },
        channel: "web",
        imagePng: image,
        ip: "",
        userAgent: "",
      }),
    { db },
  );
}

const profile = {
  taxId: "20-12345678-6",
  legalName: "X SA",
  vatCondition: "registered" as const,
  fiscalAddress: "x",
  isDefault: true,
};

describe("unir dos fichas", () => {
  it("la que queda se completa y recibe chicos, firmas y facturación; la otra redirige", async () => {
    await as("admin");
    const versionId = await waiver();
    const kept = await family({ documentNumber: "30123456", notes: "Asma" }, [
      { name: "Valentina" },
    ]);
    const dup = await family({ phone: "11 2345 6789", email: "ana@mail.com", notes: "Alergia" }, [
      { name: "Tomás", birth: "2021-03-10" },
    ]);
    await sign(dup, versionId, await kidsOf(dup));
    await saveBillingProfileAction({ owner: { customerId: kept }, profile });
    await saveBillingProfileAction({ owner: { customerId: dup }, profile });

    const preview = await mergePreviewAction({ a: kept, b: dup });
    expect(preview.ok && preview.data.cards).toHaveLength(2);
    const result = await mergeCustomersAction(
      { survivorId: kept, discardedId: dup },
      { idempotencyKey: key() },
    );
    expect(result.ok).toBe(true);

    const [survivor] = await db.select().from(customers).where(eq(customers.id, kept));
    expect(survivor).toMatchObject({
      documentNormalized: "30123456",
      phoneNormalized: "1123456789",
      emailNormalized: "ana@mail.com",
    });
    expect(survivor.notes).toContain("Asma");
    expect(survivor.notes).toContain("Alergia");
    expect((await kidsOf(kept)).length).toBe(2);
    expect(
      (await db.select().from(consentSignatures)).every(
        (signature) => signature.customerId === kept,
      ),
    ).toBe(true);
    const billing = await db.select().from(billingProfiles);
    expect(billing.every((row) => row.customerId === kept)).toBe(true);
    expect(billing.filter((row) => row.isDefault)).toHaveLength(1);

    const [old] = await db.select().from(customers).where(eq(customers.id, dup));
    expect(old.mergedIntoId).toBe(kept);
    expect(old.archivedAt).not.toBeNull();
    expect((await searchCustomers(db, "ana@mail.com")).map((row) => row.id)).toEqual([kept]);

    const [entry] = await db.select().from(auditLog).where(eq(auditLog.action, "customers.merged"));
    expect(JSON.stringify(entry)).not.toContain("Alergia");
    expect(JSON.stringify(entry)).not.toContain("Asma");
  });

  it("si la transacción se corta a mitad, no cambia nada", async () => {
    await as("admin");
    const a = await family({ documentNumber: "30123456" }, [{ name: "Valentina" }]);
    const b = await family({ phone: "1122223333" }, [{ name: "Tomás" }]);
    await expect(
      withTransaction(
        async (tx) => {
          await mergeCustomers(tx, { survivorId: a, discardedId: b, actor: { type: "system" } });
          throw new Error("corte a propósito");
        },
        { db },
      ),
    ).rejects.toThrow("corte a propósito");
    const [row] = await db.select().from(customers).where(eq(customers.id, b));
    expect(row.mergedIntoId).toBeNull();
    expect((await kidsOf(b)).length).toBe(1);
    expect(
      await db.select().from(auditLog).where(eq(auditLog.action, "customers.merged")),
    ).toHaveLength(0);
  });

  it("dos fusiones cruzadas a la vez: una gana y la otra avisa, sin quedarse trabadas", async () => {
    await as("admin");
    const a = await family({ documentNumber: "30123456" }, []);
    const b = await family({ phone: "1122223333" }, []);
    const results = await Promise.all([
      mergeCustomersAction({ survivorId: a, discardedId: b }, { idempotencyKey: key() }),
      mergeCustomersAction({ survivorId: b, discardedId: a }, { idempotencyKey: key() }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)[0]).toMatchObject({ code: "already_merged" });
  });

  it("la cuenta web pasa a la que queda; dos fichas con cuenta no se unen", async () => {
    await as("admin");
    const userA = newId();
    const userB = newId();
    await db.insert(users).values([
      { id: userA, name: "A", email: "a@mail.com", emailVerified: true },
      { id: userB, name: "B", email: "b@mail.com", emailVerified: true },
    ]);
    const kept = await family({ documentNumber: "30123456" }, []);
    const withAccount = await family({ phone: "1122223333" }, []);
    await db.update(customers).set({ userId: userA }).where(eq(customers.id, withAccount));
    expect(
      (
        await mergeCustomersAction(
          { survivorId: kept, discardedId: withAccount },
          { idempotencyKey: key() },
        )
      ).ok,
    ).toBe(true);
    const [row] = await db.select().from(customers).where(eq(customers.id, kept));
    expect(row.userId).toBe(userA);

    const other = await family({ phone: "1144445555" }, []);
    await db.update(customers).set({ userId: userB }).where(eq(customers.id, other));
    expect(
      await mergeCustomersAction(
        { survivorId: kept, discardedId: other },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "both_have_accounts" });
  });

  it("solo con customers.merge y con ingreso personal", async () => {
    await as("reception");
    const a = await family({ documentNumber: "30123456" }, []);
    const b = await family({ phone: "1122223333" }, []);
    expect(
      await mergeCustomersAction({ survivorId: a, discardedId: b }, { idempotencyKey: key() }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    await as("manager", "pin");
    expect(
      await mergeCustomersAction({ survivorId: a, discardedId: b }, { idempotencyKey: key() }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    await as("manager");
    expect(
      (await mergeCustomersAction({ survivorId: a, discardedId: b }, { idempotencyKey: key() })).ok,
    ).toBe(true);
  });
});

describe("unir dos chicos repetidos", () => {
  it("queda uno con las firmas de los dos; tienen que ser de la misma familia", async () => {
    await as("admin");
    const versionId = await waiver();
    const customerId = await family({ documentNumber: "30123456" }, [
      { name: "Valentina" },
      { name: "Valentina" },
    ]);
    const [first, second] = await kidsOf(customerId);
    await sign(customerId, versionId, [second]);
    const result = await mergeParticipantsAction(
      { customerId, survivorId: first, discardedId: second },
      { idempotencyKey: key() },
    );
    expect(result.ok).toBe(true);
    expect(await kidsOf(customerId)).toEqual([first]);
    expect((await coverageFor(db, [first]))[first].status).toBe("covered");
    const [discarded] = await db.select().from(participants).where(eq(participants.id, second));
    expect(discarded.mergedIntoId).toBe(first);

    const other = await family({ phone: "1122223333" }, [{ name: "Lola" }]);
    const [lola] = await kidsOf(other);
    expect(
      await mergeParticipantsAction(
        { customerId, survivorId: first, discardedId: lola },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "participant_not_found" });
  });
});
