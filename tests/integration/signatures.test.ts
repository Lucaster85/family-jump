import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import {
  coverageFor,
  createSigningPass,
  listCustomerSignatures,
  processSignatureImage,
  recordSignature,
  signWithPass,
  verifySigningPass,
} from "../../src/core/consents";
import {
  queueSignatureCopy,
  registerConsentJobHandlers,
  renderSignaturePdf,
  signatureKeys,
} from "../../src/core/consents/jobs";
import {
  consentSignatureParticipants,
  consentSignatures,
  customerParticipants,
  customers,
  jobs,
  legalDocuments,
  roles,
  staffMembers,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { registerEmailJobHandler } from "../../src/core/email/handler";
import { newId } from "../../src/core/ids";
import { clearJobHandlers } from "../../src/core/jobs/registry";
import { claimNextJob, runJob } from "../../src/core/jobs/worker";
import { FakeEmailProvider } from "../../src/core/providers/email";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import { createCustomerAction } from "../../src/modules/customers/actions/customer-actions";
import {
  publishLegalVersionAction,
  saveLegalDraftAction,
} from "../../src/modules/consents/actions/legal-actions";
import {
  getConsentPdfUrlForStaffAction,
  startTabletSigningAction,
} from "../../src/modules/consents/actions/signature-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let staffId = "";
let storage = new FakeStorageProvider();
const secret = "otra-clave-de-pruebas-del-personal-32-caracteres";

async function as(roleKey: string, method: "password" | "pin" = "password") {
  staffId = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id: staffId, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  session = {
    staffMemberId: staffId,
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
  storage = new FakeStorageProvider();
  setStorage(storage);
  clearJobHandlers();
  registerConsentJobHandlers({ storage: () => storage, emailEnabled: () => true });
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
  setStorage();
  clearJobHandlers();
  await testDb.pool.end();
});

let n = 0;
const key = () => `k-${Date.now()}-${n++}`;

async function signaturePng() {
  const stroke = Buffer.from(
    `<svg width="600" height="200"><path d="M20 100 C 120 10, 220 190, 580 100" stroke="black" stroke-width="6" fill="none"/></svg>`,
  );
  const png = await sharp({
    create: { width: 600, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: stroke }])
    .png()
    .toBuffer();
  return processSignatureImage(png.toString("base64"));
}

async function publish(content: string, requiresResign = true) {
  const [doc] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.kind, "jump_waiver"));
  await saveLegalDraftAction({ id: doc.id, content });
  const result = await publishLegalVersionAction(
    { id: doc.id, requiresResign, changeNote: "" },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.versionId;
}

async function family(over: Record<string, unknown> = {}) {
  const result = await createCustomerAction(
    {
      customer: {
        firstName: "Ana",
        lastName: "Pérez",
        documentType: "dni",
        documentNumber: String(30_000_000 + n++),
        phone: "",
        email: "ana@mail.com",
        birthDate: "",
        notes: "",
        ...over,
      },
      selfJumper: false,
      children: [
        {
          participant: {
            firstName: "Valentina",
            lastName: "Pérez",
            birthDate: "2019-12-02",
            documentType: "dni",
            documentNumber: "",
            notes: "",
          },
          relationship: "parent",
        },
        {
          participant: {
            firstName: "Tomás",
            lastName: "Pérez",
            birthDate: "2021-03-10",
            documentType: "dni",
            documentNumber: "",
            notes: "",
          },
          relationship: "parent",
        },
      ],
    },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

async function kidsOf(customerId: string) {
  const rows = await db
    .select({ id: customerParticipants.participantId })
    .from(customerParticipants)
    .where(eq(customerParticipants.customerId, customerId));
  return rows.map((row) => row.id);
}

const sign = async (customerId: string, versionId: string, participantIds: string[]) =>
  withTransaction(
    async (tx) =>
      recordSignature(tx, {
        customerId,
        versionId,
        participantIds,
        channel: "checkin_tablet",
        imagePng: await signaturePng(),
        ip: "10.0.0.1",
        userAgent: "Prueba",
      }),
    { db },
  );

describe("firmar", () => {
  it("guarda la firma, a quiénes cubre con su copia de datos, la huella y encola el PDF", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family();
    const kids = await kidsOf(customerId);
    const { id } = await sign(customerId, versionId, kids);
    const [row] = await db.select().from(consentSignatures).where(eq(consentSignatures.id, id));
    expect(row).toMatchObject({
      pdfStatus: "pending",
      channel: "checkin_tablet",
      signerFirstName: "Ana",
      ip: "10.0.0.1",
    });
    expect(row.contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.signatureData).not.toBeNull();
    // Vence a los 365 días (la vigencia del deslinde).
    expect(row.expiresAt!.getTime() - row.signedAt.getTime()).toBe(365 * 86_400_000);
    const covered = await db.select().from(consentSignatureParticipants);
    expect(covered.map((c) => c.participantFirstName).sort()).toEqual(["Tomás", "Valentina"]);
    const queued = await db.select().from(jobs).where(eq(jobs.type, "consents.render-pdf"));
    expect(queued).toHaveLength(1);

    const coverage = await coverageFor(db, kids);
    expect(Object.values(coverage).map((c) => c.status)).toEqual(["covered", "covered"]);
  });

  it("si un chico no es de la familia, no queda nada: ni firma, ni cobertura, ni tarea", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const mine = await family();
    const other = await family({ firstName: "Beto" });
    const [stranger] = await kidsOf(other);
    await expect(sign(mine, versionId, [...(await kidsOf(mine)), stranger])).rejects.toThrow(
      /no es de esta familia/,
    );
    expect(await db.select().from(consentSignatures)).toHaveLength(0);
    expect(await db.select().from(consentSignatureParticipants)).toHaveLength(0);
    expect(await db.select().from(jobs).where(eq(jobs.type, "consents.render-pdf"))).toHaveLength(
      0,
    );
  });

  it("no se firma una versión vieja; un texto nuevo que exige firmar deja vieja la firma", async () => {
    await as("admin");
    const v1 = await publish("Deslinde v1");
    const customerId = await family();
    const kids = await kidsOf(customerId);
    await sign(customerId, v1, kids);
    await publish("Deslinde v2, cambio menor", false);
    expect(Object.values(await coverageFor(db, kids)).map((c) => c.status)).toEqual([
      "covered",
      "covered",
    ]);
    await publish("Deslinde v3, cambio importante", true);
    expect(Object.values(await coverageFor(db, kids)).map((c) => c.status)).toEqual([
      "outdated",
      "outdated",
    ]);
    await expect(sign(customerId, v1, kids)).rejects.toThrow(/El texto cambió/);
  });

  it("si a la ficha le falta el documento, lo pide y lo guarda; sin él, no firma", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family({ documentNumber: "", email: "ana@mail.com" });
    const kids = await kidsOf(customerId);
    await expect(sign(customerId, versionId, kids)).rejects.toThrow(/Falta el documento/);
    const image = await signaturePng();
    await withTransaction(
      (tx) =>
        recordSignature(tx, {
          customerId,
          versionId,
          participantIds: kids,
          signerDocument: { documentType: "dni", documentNumber: "28.111.222" },
          channel: "web",
          imagePng: image,
          ip: "",
          userAgent: "",
        }),
      { db },
    );
    const [row] = await db.select().from(customers).where(eq(customers.id, customerId));
    expect(row.documentNormalized).toBe("28111222");
  });
});

describe("PDF y copia por email", () => {
  it("arma el PDF, guarda las claves y borra la imagen de la base; repetirlo no hace nada", async () => {
    await as("admin");
    const versionId = await publish("**Deslinde** v1\n\n- Uno\n- Dos");
    const customerId = await family();
    const { id } = await sign(customerId, versionId, await kidsOf(customerId));
    expect(await renderSignaturePdf(db, id, { storage: () => storage })).toBe(true);
    const [row] = await db.select().from(consentSignatures).where(eq(consentSignatures.id, id));
    expect(row).toMatchObject({
      pdfStatus: "ready",
      signatureData: null,
      pdfKey: signatureKeys(id).pdf,
    });
    const pdf = storage.privateObjects.get(signatureKeys(id).pdf)!;
    expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");
    expect(await renderSignaturePdf(db, id, { storage: () => storage })).toBe(false);
    expect(storage.privateObjects.size).toBe(2);
  });

  it("si se corta después de subir la imagen y antes de guardar, se repite sin duplicar", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family();
    const { id } = await sign(customerId, versionId, await kidsOf(customerId));
    let calls = 0;
    const flaky = {
      putPrivate: async (k: string, body: Buffer, options: { contentType: string }) => {
        calls += 1;
        if (calls === 2) throw new Error("corte simulado");
        return storage.putPrivate(k, body, options);
      },
    };
    await expect(renderSignaturePdf(db, id, { storage: () => flaky })).rejects.toThrow(
      "corte simulado",
    );
    const [pending] = await db.select().from(consentSignatures).where(eq(consentSignatures.id, id));
    expect(pending).toMatchObject({ pdfStatus: "pending" });
    expect(pending.signatureData).not.toBeNull();
    expect(await renderSignaturePdf(db, id, { storage: () => storage })).toBe(true);
    expect(storage.privateObjects.size).toBe(2);
  });

  it("la tarea encola la copia; el email sale con el PDF adjunto y una sola vez", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family();
    const { id } = await sign(customerId, versionId, await kidsOf(customerId));
    const provider = new FakeEmailProvider();
    registerEmailJobHandler({
      provider: () => provider,
      config: () => ({ appEnv: "local" }),
      brand: async () => ({ name: "Mi negocio", logoUrl: null }),
      storage: () => storage,
      log: () => {},
    });
    const at = new Date(Date.now() + 1000);
    for (let i = 0; i < 4; i++) {
      const job = await claimNextJob(db, "prueba", at);
      if (!job) break;
      await runJob(db, job, () => at);
    }
    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0].to).toBe("ana@mail.com");
    expect(provider.sent[0].attachments?.[0]).toMatchObject({
      filename: "consentimiento.pdf",
      contentType: "application/pdf",
    });
    expect(provider.sent[0].attachments?.[0].content.subarray(0, 5).toString()).toBe("%PDF-");
    const [row] = await db.select().from(consentSignatures).where(eq(consentSignatures.id, id));
    expect(row.emailedAt).not.toBeNull();
    expect(await queueSignatureCopy(db, id)).toBe(false);
  });

  it("sin proveedor de email no se encola la copia", async () => {
    clearJobHandlers();
    registerConsentJobHandlers({ storage: () => storage, emailEnabled: () => false });
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family();
    await sign(customerId, versionId, await kidsOf(customerId));
    const at = new Date(Date.now() + 1000);
    const job = await claimNextJob(db, "prueba", at);
    await runJob(db, job!, () => at);
    expect(await db.select().from(jobs).where(eq(jobs.type, "consents.email-copy"))).toHaveLength(
      0,
    );
  });
});

describe("firma en la tablet", () => {
  it("un pase sirve una sola vez: el segundo intento devuelve la misma firma", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family();
    const kids = await kidsOf(customerId);
    const deviceId = newId();
    const now = new Date();
    const { token } = createSigningPass(
      secret,
      { customerId, participantIds: kids, versionId, deviceId, startedBy: staffId },
      now,
    );
    const pass = verifySigningPass(secret, token, deviceId, now)!;
    const image = await signaturePng();
    const first = await signWithPass(db, pass, {
      imagePng: image,
      ip: "1.1.1.1",
      userAgent: "Tablet",
    });
    const second = await signWithPass(db, pass, {
      imagePng: image,
      ip: "1.1.1.1",
      userAgent: "Tablet",
    });
    expect(second).toEqual({ signatureId: first.signatureId, replayed: true });
    const rows = await db.select().from(consentSignatures);
    expect(rows).toHaveLength(1);
    // Queda a nombre de quien inició la firma en la ficha.
    expect(rows[0].createdBy).toBe(staffId);
  });

  it("iniciarla exige un puesto con PIN, un deslinde publicado y chicos de la familia", async () => {
    await as("reception");
    const customerId = await family();
    const kids = await kidsOf(customerId);
    // Con usuario y contraseña (no es un puesto): no.
    expect(await startTabletSigningAction({ customerId, participantIds: kids })).toMatchObject({
      ok: false,
      code: "not_a_station",
    });
    await as("reception", "pin");
    expect(await startTabletSigningAction({ customerId, participantIds: kids })).toMatchObject({
      ok: false,
      code: "nothing_to_sign",
    });
    await as("admin");
    await publish("Deslinde v1");
    await as("reception", "pin");
    const other = await family({ firstName: "Beto" });
    expect(
      await startTabletSigningAction({ customerId, participantIds: await kidsOf(other) }),
    ).toMatchObject({ ok: false, code: "participant_not_found" });
    // Sin el permiso de tomar firmas, tampoco.
    await as("content_editor", "pin");
    expect(await startTabletSigningAction({ customerId, participantIds: kids })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });
});

describe("PDF para el personal", () => {
  it("da un enlace firmado cuando está listo, y avisa si se está generando", async () => {
    await as("admin");
    const versionId = await publish("Deslinde v1");
    const customerId = await family();
    const { id } = await sign(customerId, versionId, await kidsOf(customerId));
    expect(await getConsentPdfUrlForStaffAction({ signatureId: id })).toMatchObject({
      ok: false,
      code: "pdf_pending",
    });
    await renderSignaturePdf(db, id, { storage: () => storage });
    const result = await getConsentPdfUrlForStaffAction({ signatureId: id });
    expect(result.ok).toBe(true);
    const list = await listCustomerSignatures(db, customerId);
    expect(list[0]).toMatchObject({
      pdfStatus: "ready",
      covers: expect.arrayContaining(["Valentina Pérez"]),
    });
  });
});
