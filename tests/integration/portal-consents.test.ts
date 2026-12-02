import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext } from "../../src/core/auth/authorize";
import { coverageFor, publishLegalVersion } from "../../src/core/consents";
import { notifyNewVersionBatch, renderSignaturePdf } from "../../src/core/consents/jobs";
import {
  consentSignatures,
  jobs,
  legalDocumentVersions,
  legalDocuments,
  notificationsLog,
  roles,
  staffMembers,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import {
  publishLegalVersionAction,
  saveLegalDraftAction,
} from "../../src/modules/consents/actions/legal-actions";
import {
  getMyConsentPdfUrlAction,
  signMyConsentAction,
} from "../../src/modules/consents/actions/portal-consent-actions";
import {
  addMyParticipantAction,
  completeProfileAction,
} from "../../src/modules/customers/actions/portal-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let customerUser: string | null = null;
let staffId: string | null = null;
let modules = ["consents"];
let storage = new FakeStorageProvider();

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  customerUser = null;
  staffId = null;
  modules = ["consents"];
  storage = new FakeStorageProvider();
  setStorage(storage);
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () =>
      staffId
        ? {
            staffMemberId: staffId,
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
    getClientIp: async () => "190.0.0.1",
    getUserAgent: async () => "Celular",
  });
});
afterAll(async () => {
  setActionRuntime();
  setStorage();
  await testDb.pool.end();
});

let n = 0;
const key = () => `c-${Date.now()}-${n++}`;

async function png() {
  const stroke = Buffer.from(
    `<svg width="600" height="200"><path d="M20 100 C 120 10, 220 190, 580 100" stroke="black" stroke-width="6" fill="none"/></svg>`,
  );
  return (
    await sharp({
      create: { width: 600, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: stroke }])
      .png()
      .toBuffer()
  ).toString("base64");
}

async function asAdmin() {
  staffId = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, "admin"));
  await db
    .insert(staffMembers)
    .values({ id: staffId, firstName: "A", lastName: "B", roleId: role.id });
}

async function publishWaiver(content: string, requiresResign = true) {
  const previous = staffId;
  await asAdmin();
  const [doc] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.kind, "jump_waiver"));
  await saveLegalDraftAction({ id: doc.id, content });
  const result = await publishLegalVersionAction(
    { id: doc.id, requiresResign, changeNote: "" },
    { idempotencyKey: key() },
  );
  staffId = previous;
  if (!result.ok) throw new Error(result.message);
  return result.data.versionId;
}

async function familyFor(email: string, kids: string[]) {
  const userId = newId();
  await db.insert(users).values({ id: userId, name: "Ana Pérez", email, emailVerified: true });
  customerUser = userId;
  const done = await completeProfileAction(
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
    },
    { idempotencyKey: key() },
  );
  if (!done.ok) throw new Error(done.message);
  const ids: string[] = [];
  for (const firstName of kids) {
    const added = await addMyParticipantAction({
      child: {
        participant: {
          firstName,
          lastName: "Pérez",
          birthDate: "2019-12-02",
          documentType: "dni",
          documentNumber: "",
          notes: "",
        },
        relationship: "parent",
      },
    });
    if (!added.ok) throw new Error(added.message);
    ids.push(added.data.id);
  }
  return { userId, customerId: done.data.id, kids: ids };
}

describe("firmar desde el celular", () => {
  it("firma por dos chicos: quedan cubiertos, con canal web, IP y navegador", async () => {
    const versionId = await publishWaiver("Deslinde v1");
    const { kids, customerId } = await familyFor("a@mail.com", ["Valentina", "Tomás"]);
    const result = await signMyConsentAction(
      { versionId, participantIds: kids, signature: await png(), accepted: true },
      { idempotencyKey: key() },
    );
    expect(result.ok).toBe(true);
    const [row] = await db
      .select()
      .from(consentSignatures)
      .where(eq(consentSignatures.customerId, customerId));
    expect(row).toMatchObject({
      channel: "web",
      ip: "190.0.0.1",
      userAgent: "Celular",
      pdfStatus: "pending",
    });
    expect(Object.values(await coverageFor(db, kids)).map((c) => c.status)).toEqual([
      "covered",
      "covered",
    ]);
  });

  it("no firma por un chico de otra familia ni sin aceptar; un doble toque firma una vez", async () => {
    const versionId = await publishWaiver("Deslinde v1");
    const other = await familyFor("b@mail.com", ["Lola"]);
    const mine = await familyFor("a@mail.com", ["Valentina"]);
    const signature = await png();
    expect(
      await signMyConsentAction(
        { versionId, participantIds: [...mine.kids, ...other.kids], signature, accepted: true },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "participant_not_found" });
    expect(
      await signMyConsentAction(
        { versionId, participantIds: mine.kids, signature, accepted: false as never },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "invalid_input" });
    const k = key();
    await signMyConsentAction(
      { versionId, participantIds: mine.kids, signature, accepted: true },
      { idempotencyKey: k },
    );
    await signMyConsentAction(
      { versionId, participantIds: mine.kids, signature, accepted: true },
      { idempotencyKey: k },
    );
    expect(await db.select().from(consentSignatures)).toHaveLength(1);
  });

  it("solo descarga el PDF de una firma propia", async () => {
    const versionId = await publishWaiver("Deslinde v1");
    const a = await familyFor("a@mail.com", ["Valentina"]);
    const signed = await signMyConsentAction(
      { versionId, participantIds: a.kids, signature: await png(), accepted: true },
      { idempotencyKey: key() },
    );
    if (!signed.ok) throw new Error(signed.message);
    expect(await getMyConsentPdfUrlAction({ signatureId: signed.data.signatureId })).toMatchObject({
      ok: false,
      code: "pdf_pending",
    });
    await renderSignaturePdf(db, signed.data.signatureId, { storage: () => storage });
    expect((await getMyConsentPdfUrlAction({ signatureId: signed.data.signatureId })).ok).toBe(
      true,
    );
    await familyFor("b@mail.com", ["Lola"]);
    expect(await getMyConsentPdfUrlAction({ signatureId: signed.data.signatureId })).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("con el módulo de consentimientos apagado, no se firma", async () => {
    const versionId = await publishWaiver("Deslinde v1");
    const { kids } = await familyFor("a@mail.com", ["Valentina"]);
    modules = [];
    expect(
      await signMyConsentAction(
        { versionId, participantIds: kids, signature: await png(), accepted: true },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });
});

describe("aviso de versión nueva", () => {
  it("se encola solo con email y solo si la versión exige volver a firmar", async () => {
    await publishWaiver("Deslinde v1");
    const [doc] = await db
      .select()
      .from(legalDocuments)
      .where(eq(legalDocuments.kind, "jump_waiver"));
    const publish = (requiresResign: boolean, notifySigners: boolean) =>
      withTransaction(
        async (tx) => {
          await tx.insert(legalDocumentVersions).values({
            legalDocumentId: doc.id,
            versionNumber: n++ + 10,
            content: "x",
            status: "draft",
          });
          return publishLegalVersion(tx, {
            legalDocumentId: doc.id,
            requiresResign,
            changeNote: "",
            actor: { type: "system" },
            actorId: null,
            notifySigners,
          });
        },
        { db },
      );
    const queued = async () =>
      (await db.select().from(jobs).where(eq(jobs.type, "consents.notify-new-version"))).length;
    await publish(true, false);
    expect(await queued()).toBe(0);
    await publish(false, true);
    expect(await queued()).toBe(0);
    await publish(true, true);
    expect(await queued()).toBe(1);
  });

  it("avisa a quien firmó una versión anterior, una sola vez, y no a quien firmó la nueva", async () => {
    const v1 = await publishWaiver("Deslinde v1");
    const old = await familyFor("vieja@mail.com", ["Valentina"]);
    await signMyConsentAction(
      { versionId: v1, participantIds: old.kids, signature: await png(), accepted: true },
      { idempotencyKey: key() },
    );
    const v2 = await publishWaiver("Deslinde v2", true);
    const fresh = await familyFor("nueva@mail.com", ["Lola"]);
    await signMyConsentAction(
      { versionId: v2, participantIds: fresh.kids, signature: await png(), accepted: true },
      { idempotencyKey: key() },
    );
    const run = () =>
      notifyNewVersionBatch(db, {
        versionId: v2,
        afterCustomerId: null,
        signUrl: "https://ejemplo.com/cuenta/consentimiento",
        now: new Date(),
      });
    expect(await run()).toEqual({ notified: 1, next: null });
    expect(await run()).toEqual({ notified: 0, next: null });
    const sent = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.template, "consent-new-version"));
    expect(sent.map((s) => s.recipient)).toEqual(["vieja@mail.com"]);
  });
});
