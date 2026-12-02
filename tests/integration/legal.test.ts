import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import {
  getPublicLegalText,
  hashText,
  listLegalDocuments,
  publicLegalLinks,
} from "../../src/core/consents";
import {
  auditLog,
  legalDocumentVersions,
  legalDocuments,
  roles,
  staffMembers,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  publishLegalVersionAction,
  resetLegalDraftAction,
  saveLegalDraftAction,
  updateLegalDocumentAction,
} from "../../src/modules/consents/actions/legal-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["consents", "groups"];

async function as(roleKey: string, extra: string[] = [], method: "password" | "pin" = "password") {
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
  void extra;
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  modules = ["consents", "groups"];
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => modules.includes(key),
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

async function documentId(kind: string) {
  const [row] = await db.select().from(legalDocuments).where(eq(legalDocuments.kind, kind));
  return row.id;
}
let keys = 0;
const key = () => `pub-${Date.now()}-${keys++}`;

describe("textos legales", () => {
  it("la migración trae los cuatro tipos fijos con su vigencia inicial", async () => {
    const all = await db.select().from(legalDocuments);
    expect(all.map((d) => d.kind).sort()).toEqual([
      "group_waiver",
      "jump_waiver",
      "privacy",
      "web_terms",
    ]);
    expect(all.find((d) => d.kind === "jump_waiver")).toMatchObject({
      requiresSignature: true,
      validityDays: 365,
    });
    expect(all.find((d) => d.kind === "privacy")).toMatchObject({
      requiresSignature: false,
      validityDays: null,
    });
  });

  it("borrador, publicar (la primera exige firmar) y una segunda versión retira la anterior", async () => {
    await as("admin");
    const id = await documentId("jump_waiver");
    expect((await saveLegalDraftAction({ id, content: "**Deslinde** de prueba" })).ok).toBe(true);
    // Guardar de nuevo actualiza el mismo borrador.
    expect((await saveLegalDraftAction({ id, content: "**Deslinde** de prueba, v1" })).ok).toBe(
      true,
    );
    expect(await db.select().from(legalDocumentVersions)).toHaveLength(1);

    const first = await publishLegalVersionAction(
      { id, requiresResign: false, changeNote: "" },
      { idempotencyKey: key() },
    );
    expect(first).toMatchObject({ ok: true, data: { versionNumber: 1, requiresResign: true } });

    await saveLegalDraftAction({ id, content: "**Deslinde** de prueba, v2" });
    const second = await publishLegalVersionAction(
      { id, requiresResign: false, changeNote: "Corrección de tipeo" },
      { idempotencyKey: key() },
    );
    expect(second).toMatchObject({ ok: true, data: { versionNumber: 2, requiresResign: false } });

    const versions = await db.select().from(legalDocumentVersions);
    expect(versions.map((v) => [v.versionNumber, v.status]).sort()).toEqual([
      [1, "retired"],
      [2, "published"],
    ]);
    const published = versions.find((v) => v.status === "published")!;
    expect(published.contentHash).toBe(hashText("**Deslinde** de prueba, v2"));
    expect(published.publishedBy).toBe(session!.staffMemberId);
    const logs = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "legal.version_published"));
    expect(logs).toHaveLength(2);
    expect(logs.map((l) => l.reason)).toContain("Corrección de tipeo");
  });

  it("sin borrador no hay nada para publicar; publicar dos veces con la misma clave publica una sola", async () => {
    await as("admin");
    const id = await documentId("privacy");
    expect(
      await publishLegalVersionAction(
        { id, requiresResign: true, changeNote: "" },
        { idempotencyKey: key() },
      ),
    ).toMatchObject({ ok: false, code: "no_draft" });
    await saveLegalDraftAction({ id, content: "Privacidad" });
    const k = key();
    const a = await publishLegalVersionAction(
      { id, requiresResign: true, changeNote: "" },
      { idempotencyKey: k },
    );
    const b = await publishLegalVersionAction(
      { id, requiresResign: true, changeNote: "" },
      { idempotencyKey: k },
    );
    expect(a).toEqual(b);
    expect(await db.select().from(legalDocumentVersions)).toHaveLength(1);
  });

  it("una versión publicada no se edita: el borrador nuevo es otra versión", async () => {
    await as("admin");
    const id = await documentId("web_terms");
    await saveLegalDraftAction({ id, content: "Términos 1" });
    await publishLegalVersionAction(
      { id, requiresResign: true, changeNote: "" },
      { idempotencyKey: key() },
    );
    await saveLegalDraftAction({ id, content: "Términos 2" });
    const rows = await db.select().from(legalDocumentVersions);
    expect(rows.find((r) => r.status === "published")?.content).toBe("Términos 1");
    expect(rows.find((r) => r.status === "draft")).toMatchObject({
      versionNumber: 2,
      content: "Términos 2",
    });
    expect((await resetLegalDraftAction({ id })).ok).toBe(true);
    const [draft] = await db
      .select()
      .from(legalDocumentVersions)
      .where(eq(legalDocumentVersions.status, "draft"));
    expect(draft.content).toBe("Términos 1");
  });

  it("no acepta HTML ni links peligrosos", async () => {
    await as("admin");
    const id = await documentId("jump_waiver");
    for (const content of [
      "Hola <script>alert(1)</script>",
      "[clic](javascript:alert(1))",
      "<b>negrita</b>",
    ]) {
      const result = await saveLegalDraftAction({ id, content });
      expect(result, content).toMatchObject({ ok: false, code: "invalid_input" });
    }
    expect(await db.select().from(legalDocumentVersions)).toHaveLength(0);
  });

  it("solo publica quien tiene legal.publish; con PIN no se edita; el módulo apagado lo bloquea", async () => {
    await as("manager");
    const id = await documentId("jump_waiver");
    expect(await saveLegalDraftAction({ id, content: "x" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    await as("admin", [], "pin");
    expect(await saveLegalDraftAction({ id, content: "x" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    await as("admin");
    modules = ["groups"];
    expect(await saveLegalDraftAction({ id, content: "x" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });

  it("el texto de grupos solo existe con el módulo de grupos", async () => {
    await as("admin");
    modules = ["consents"];
    const id = await documentId("group_waiver");
    expect(await saveLegalDraftAction({ id, content: "Grupos" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });

  it("ajustes: cambia nombre y vigencia, con auditoría", async () => {
    await as("admin");
    const id = await documentId("jump_waiver");
    const result = await updateLegalDocumentAction({
      id,
      settings: { name: "Deslinde anual", validityDays: 180 },
    });
    expect(result.ok).toBe(true);
    const [row] = await db.select().from(legalDocuments).where(eq(legalDocuments.id, id));
    expect(row).toMatchObject({ name: "Deslinde anual", validityDays: 180 });
    expect(
      await db.select().from(auditLog).where(eq(auditLog.action, "legal.settings_changed")),
    ).toHaveLength(1);
    expect(
      await updateLegalDocumentAction({ id, settings: { name: "x", validityDays: 0 } }),
    ).toMatchObject({ ok: false, code: "invalid_input" });
  });

  it("la web solo ve lo publicado: textos y enlaces del pie", async () => {
    await as("admin");
    const terms = await documentId("web_terms");
    expect(await publicLegalLinks(db)).toEqual([]);
    expect(await getPublicLegalText(db, "web_terms")).toBeNull();
    await saveLegalDraftAction({ id: terms, content: "Términos vigentes" });
    expect(await getPublicLegalText(db, "web_terms")).toBeNull();
    await publishLegalVersionAction(
      { id: terms, requiresResign: true, changeNote: "" },
      { idempotencyKey: key() },
    );
    await saveLegalDraftAction({ id: terms, content: "Borrador sin publicar" });
    expect(await getPublicLegalText(db, "web_terms")).toMatchObject({
      versionNumber: 1,
      content: "Términos vigentes",
    });
    expect(await publicLegalLinks(db)).toEqual([
      { label: "Términos y condiciones de la web", href: "/terminos" },
    ]);
    const summary = await listLegalDocuments(db, ["web_terms"]);
    expect(summary[0]).toMatchObject({ hasDraft: true, published: { versionNumber: 1 } });
  });
});
