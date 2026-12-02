import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext } from "../../src/core/auth/authorize";
import {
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
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  publishLegalVersionAction,
  saveLegalDraftAction,
} from "../../src/modules/consents/actions/legal-actions";
import {
  addMyParticipantAction,
  archiveMyBillingProfileAction,
  completeProfileAction,
  saveMyBillingProfileAction,
  setMySelfJumperAction,
  unlinkMyParticipantAction,
  updateMyParticipantAction,
  updateMyProfileAction,
} from "../../src/modules/customers/actions/portal-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let customerUser: string | null = null;
let staff: { staffMemberId: string } | null = null;
let modules = ["consents"];

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  customerUser = null;
  staff = null;
  modules = ["consents"];
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () =>
      staff
        ? {
            staffMemberId: staff.staffMemberId,
            userId: newId(),
            isSuperadmin: false,
            method: "password",
            locationIds: [],
          }
        : null,
    getCustomerSession: async () => (customerUser ? { userId: customerUser } : null),
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => modules.includes(key),
    }),
    getClientIp: async () => "200.1.1.1",
    getUserAgent: async () => "Navegador de prueba",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

let n = 0;
const key = () => `p-${Date.now()}-${n++}`;

async function account(email: string, name = "Ana Pérez") {
  const id = newId();
  await db.insert(users).values({ id, name, email, emailVerified: true });
  return id;
}

const me = (over: Record<string, unknown> = {}) => ({
  firstName: "Ana",
  lastName: "Pérez",
  documentType: "dni" as const,
  documentNumber: String(30_000_000 + n++),
  phone: "11 2345 6789",
  email: "",
  birthDate: "1990-04-02",
  notes: "",
  ...over,
});

async function complete(userId: string, over: Record<string, unknown> = {}) {
  customerUser = userId;
  const result = await completeProfileAction(
    { customer: me(over), selfJumper: false, acceptLegal: true },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result.data.id;
}

const child = (firstName: string) => ({
  participant: {
    firstName,
    lastName: "Pérez",
    birthDate: "2019-12-02",
    documentType: "dni" as const,
    documentNumber: "",
    notes: "",
  },
  relationship: "parent" as const,
});

async function publish(kind: string, content: string) {
  const adminId = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, "admin"));
  await db
    .insert(staffMembers)
    .values({ id: adminId, firstName: "A", lastName: "B", roleId: role.id });
  const previous = staff;
  staff = { staffMemberId: adminId };
  const [doc] = await db.select().from(legalDocuments).where(eq(legalDocuments.kind, kind));
  await saveLegalDraftAction({ id: doc.id, content });
  await publishLegalVersionAction(
    { id: doc.id, requiresResign: true, changeNote: "" },
    { idempotencyKey: key() },
  );
  staff = previous;
}

describe("primera entrada", () => {
  it("crea la ficha con el email de la cuenta; si ya tiene, no hace nada", async () => {
    const userId = await account("Ana@Mail.com");
    const id = await complete(userId, { email: "otro@mail.com" });
    const [row] = await db.select().from(customers).where(eq(customers.id, id));
    expect(row).toMatchObject({
      userId,
      source: "web",
      email: "Ana@Mail.com",
      emailNormalized: "ana@mail.com",
    });
    const again = await completeProfileAction(
      { customer: me(), selfJumper: false, acceptLegal: true },
      { idempotencyKey: key() },
    );
    expect(again).toEqual({ ok: true, data: { id, created: false } });
    expect(await db.select().from(customers)).toHaveLength(1);
  });

  it("documento y teléfono son obligatorios", async () => {
    customerUser = await account("a@mail.com");
    const result = await completeProfileAction(
      { customer: me({ documentNumber: "", phone: "" }), selfJumper: false, acceptLegal: false },
      { idempotencyKey: key() },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors?.["customer.documentNumber"]).toBeDefined();
      expect(result.fieldErrors?.["customer.phone"]).toBeDefined();
    }
  });

  it("sin textos publicados no pide aceptar nada; con textos, exige aceptarlos y guarda la aceptación", async () => {
    customerUser = await account("a@mail.com");
    expect(
      (
        await completeProfileAction(
          { customer: me(), selfJumper: false, acceptLegal: false },
          { idempotencyKey: key() },
        )
      ).ok,
    ).toBe(true);
    expect(await db.select().from(consentSignatures)).toHaveLength(0);

    await publish("web_terms", "Términos");
    await publish("privacy", "Privacidad");
    customerUser = await account("b@mail.com");
    const refused = await completeProfileAction(
      { customer: me(), selfJumper: false, acceptLegal: false },
      { idempotencyKey: key() },
    );
    expect(refused).toMatchObject({ ok: false, code: "legal_required" });
    expect(await db.select().from(customers)).toHaveLength(1);

    const customerId = await complete(customerUser);
    const accepted = await db
      .select()
      .from(consentSignatures)
      .where(eq(consentSignatures.customerId, customerId));
    expect(accepted).toHaveLength(2);
    expect(accepted[0]).toMatchObject({
      channel: "web",
      pdfStatus: "not_required",
      ip: "200.1.1.1",
      userAgent: "Navegador de prueba",
      signatureData: null,
    });
  });

  it("sin sesión de cliente no hace nada", async () => {
    customerUser = null;
    expect(
      await completeProfileAction(
        { customer: me(), selfJumper: false, acceptLegal: true },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });
});

describe("pertenencia: un cliente nunca toca la familia de otro", () => {
  it("en cada acción del portal, los identificadores de otra familia responden como inexistentes", async () => {
    // B tiene a su hija y sus datos de facturación.
    const userB = await account("b@mail.com", "Beto Gómez");
    await complete(userB, { firstName: "Beto", lastName: "Gómez" });
    await addMyParticipantAction({ child: child("Lola") });
    await saveMyBillingProfileAction({
      profile: {
        taxId: "20-12345678-6",
        legalName: "Gómez SA",
        vatCondition: "registered",
        fiscalAddress: "x",
        isDefault: true,
      },
    });
    const [lola] = await db.select().from(participants).where(eq(participants.firstName, "Lola"));
    const [bBilling] = await db.select().from(billingProfiles);

    // A intenta tocar todo lo de B.
    const userA = await account("a@mail.com");
    await complete(userA);
    const attempts = [
      await updateMyParticipantAction({
        participantId: lola.id,
        participant: child("Hackeada").participant,
      }),
      await unlinkMyParticipantAction({ participantId: lola.id }),
      await saveMyBillingProfileAction({
        id: bBilling.id,
        profile: {
          taxId: "20-12345678-6",
          legalName: "Robada",
          vatCondition: "registered",
          fiscalAddress: "x",
          isDefault: true,
        },
      }),
      await archiveMyBillingProfileAction({ id: bBilling.id }),
    ];
    for (const attempt of attempts) expect(attempt.ok, JSON.stringify(attempt)).toBe(false);
    const [stillLola] = await db.select().from(participants).where(eq(participants.id, lola.id));
    expect(stillLola).toMatchObject({ firstName: "Lola", archivedAt: null });
    const [stillB] = await db
      .select()
      .from(billingProfiles)
      .where(eq(billingProfiles.id, bBilling.id));
    expect(stillB).toMatchObject({ legalName: "Gómez SA", archivedAt: null });
    expect(
      await db
        .select()
        .from(customerParticipants)
        .where(eq(customerParticipants.participantId, lola.id)),
    ).toHaveLength(1);
  });

  it("todo lo propio funciona: datos, chicos, también salto y facturación", async () => {
    const userA = await account("a@mail.com");
    const id = await complete(userA);
    expect((await updateMyProfileAction({ customer: me({ firstName: "Anabella" }) })).ok).toBe(
      true,
    );
    const [row] = await db.select().from(customers).where(eq(customers.id, id));
    expect(row).toMatchObject({ firstName: "Anabella", email: "a@mail.com" });
    const added = await addMyParticipantAction({ child: child("Valentina") });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(
      (
        await updateMyParticipantAction({
          participantId: added.data.id,
          participant: child("Valen").participant,
        })
      ).ok,
    ).toBe(true);
    expect((await setMySelfJumperAction({ jumps: true })).ok).toBe(true);
    expect((await unlinkMyParticipantAction({ participantId: added.data.id })).ok).toBe(true);
  });

  it("sin ficha completa, las acciones del portal no hacen nada", async () => {
    customerUser = await account("a@mail.com");
    expect(await addMyParticipantAction({ child: child("x") })).toMatchObject({
      ok: false,
      code: "profile_incomplete",
    });
  });
});
