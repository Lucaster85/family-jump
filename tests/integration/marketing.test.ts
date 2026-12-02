import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { pendingAcceptances } from "../../src/core/consents";
import { currentMarketingChoices, marketingHistory } from "../../src/core/customers";
import {
  legalDocuments,
  marketingConsents,
  roles,
  staffMembers,
  users,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  publishLegalVersionAction,
  saveLegalDraftAction,
} from "../../src/modules/consents/actions/legal-actions";
import { setMarketingChoiceAction } from "../../src/modules/customers/actions/customer-actions";
import {
  acceptMyLegalTextsAction,
  completeProfileAction,
  setMyMarketingChoiceAction,
} from "../../src/modules/customers/actions/portal-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let customerUser: string | null = null;
let staff: StaffSession | null = null;

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await setSetting("business.identity", { name: "Salto Alto" }, "test", db);
  clearSettingsCache();
  customerUser = null;
  staff = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => staff,
    getCustomerSession: async () => (customerUser ? { userId: customerUser } : null),
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async () => true,
    }),
    getClientIp: async () => "1.1.1.1",
  });
});
afterAll(async () => {
  setActionRuntime();
  clearSettingsCache();
  await testDb.pool.end();
});

let n = 0;
const key = () => `m-${Date.now()}-${n++}`;

async function as(roleKey: string) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: "Rita", lastName: "Recepción", roleId: role.id });
  staff = {
    staffMemberId: id,
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
}

async function client(marketing = { email: false, whatsapp: false }) {
  const userId = newId();
  await db
    .insert(users)
    .values({ id: userId, name: "Ana Pérez", email: `a${n++}@mail.com`, emailVerified: true });
  customerUser = userId;
  const result = await completeProfileAction(
    {
      customer: {
        firstName: "Ana",
        lastName: "Pérez",
        documentType: "dni",
        documentNumber: String(30_000_000 + n++),
        phone: "1123456789",
        email: "",
        birthDate: "",
        notes: "",
      },
      selfJumper: false,
      acceptLegal: true,
      marketing,
    },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

async function publish(kind: string, content: string, requiresResign = true) {
  const previous = staff;
  await as("admin");
  const [doc] = await db.select().from(legalDocuments).where(eq(legalDocuments.kind, kind));
  await saveLegalDraftAction({ id: doc.id, content });
  await publishLegalVersionAction(
    { id: doc.id, requiresResign, changeNote: "" },
    { idempotencyKey: key() },
  );
  staff = previous;
}

describe("opt-in de marketing", () => {
  it("las casillas vienen sin tildar: sin aceptar, no queda ninguna fila", async () => {
    const id = await client();
    expect(await db.select().from(marketingConsents)).toHaveLength(0);
    expect(await currentMarketingChoices(db, id)).toEqual({ email: false, whatsapp: false });
  });

  it("al crear la cuenta queda registrada la aceptación con el texto mostrado", async () => {
    const id = await client({ email: true, whatsapp: false });
    const [row] = await db.select().from(marketingConsents);
    expect(row).toMatchObject({
      customerId: id,
      channel: "email",
      action: "opt_in",
      source: "signup",
      textShown: "Quiero recibir novedades y promociones de Salto Alto por email",
    });
  });

  it("prender y apagar deja dos filas; repetir el mismo estado no agrega nada", async () => {
    const id = await client();
    await setMyMarketingChoiceAction({ channel: "whatsapp", optIn: true });
    await setMyMarketingChoiceAction({ channel: "whatsapp", optIn: true });
    await setMyMarketingChoiceAction({ channel: "whatsapp", optIn: false });
    const rows = await marketingHistory(db, id);
    expect(rows.map((r) => r.action)).toEqual(["opt_out", "opt_in"]);
    expect(await currentMarketingChoices(db, id)).toEqual({ email: false, whatsapp: false });
  });

  it("recepción lo cambia desde la ficha y queda quién lo cargó; sin permiso, no", async () => {
    const id = await client();
    await as("reception");
    expect(
      (await setMarketingChoiceAction({ customerId: id, channel: "email", optIn: true })).ok,
    ).toBe(true);
    const [entry] = await marketingHistory(db, id);
    expect(entry).toMatchObject({ source: "reception", staffFirstName: "Rita" });
    await as("content_editor");
    expect(
      await setMarketingChoiceAction({ customerId: id, channel: "email", optIn: false }),
    ).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });

  it("cada cliente cambia solo lo suyo", async () => {
    const a = await client();
    const b = await client();
    await setMyMarketingChoiceAction({ channel: "email", optIn: true });
    expect((await currentMarketingChoices(db, b)).email).toBe(true);
    expect((await currentMarketingChoices(db, a)).email).toBe(false);
  });
});

describe("nueva aceptación de términos y privacidad", () => {
  it("una versión que exige aceptar de nuevo queda pendiente hasta aceptarla; una corrección, no", async () => {
    await publish("privacy", "Privacidad v1");
    const id = await client();
    expect(await pendingAcceptances(db, id)).toEqual([]);
    await publish("privacy", "Privacidad v2, corrección", false);
    expect(await pendingAcceptances(db, id)).toEqual([]);
    await publish("privacy", "Privacidad v3, cambio importante", true);
    const pending = await pendingAcceptances(db, id);
    expect(pending.map((p) => p.kind)).toEqual(["privacy"]);
    const result = await acceptMyLegalTextsAction(
      { versionIds: pending.map((p) => p.versionId) },
      { idempotencyKey: key() },
    );
    expect(result).toEqual({ ok: true, data: { accepted: 1, remaining: 0 } });
    expect(await pendingAcceptances(db, id)).toEqual([]);
  });

  it("una versión que no está pendiente no se acepta de más", async () => {
    await publish("web_terms", "Términos v1");
    await client();
    const result = await acceptMyLegalTextsAction(
      { versionIds: [newId()] },
      { idempotencyKey: key() },
    );
    expect(result).toEqual({ ok: true, data: { accepted: 0, remaining: 0 } });
  });
});
