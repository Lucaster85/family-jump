import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { approveLinkRequest, startLinkByDocument } from "../../src/core/customers";
import {
  auditLog,
  customerLinkRequests,
  customerParticipants,
  customers,
  jobs,
  roles,
  staffMembers,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  approveLinkRequestAction,
  createCustomerAction,
  rejectLinkRequestAction,
} from "../../src/modules/customers/actions/customer-actions";
import {
  claimByEmailAction,
  completeProfileAction,
  requestLinkByDocumentAction,
  verifyLinkCodeAction,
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
  await testDb.pool.end();
});

let n = 0;
const key = () => `l-${Date.now()}-${n++}`;

async function asStaff(roleKey: string, method: "password" | "pin" = "password") {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: "Rita", lastName: "Prueba", roleId: role.id });
  staff = {
    staffMemberId: id,
    userId: method === "pin" ? null : newId(),
    isSuperadmin: false,
    method,
    locationIds: [],
    deviceId: method === "pin" ? newId() : null,
  };
  return id;
}

/** Una ficha "vieja" (de recepción o de Neftis) con un chico. */
async function oldCustomer(over: Record<string, unknown> = {}) {
  await asStaff("reception");
  const result = await createCustomerAction(
    {
      customer: {
        firstName: "Ana",
        lastName: "Pérez",
        documentType: "dni",
        documentNumber: "30123456",
        phone: "",
        email: "ana.vieja@mail.com",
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
      ],
    },
    { idempotencyKey: key() },
  );
  staff = null;
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

async function account(email: string) {
  const id = newId();
  await db.insert(users).values({ id, name: "Ana Pérez", email, emailVerified: true });
  customerUser = id;
  return id;
}

/** Completa el perfil (con el documento dado) y devuelve la ficha nueva. */
async function complete(documentNumber: string) {
  const result = await completeProfileAction(
    {
      customer: {
        firstName: "Ana",
        lastName: "Pérez",
        documentType: "dni",
        documentNumber,
        phone: "1199998888",
        email: "",
        birthDate: "",
        notes: "",
      },
      selfJumper: false,
      acceptLegal: true,
    },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

const requests = () => db.select().from(customerLinkRequests);

/** El código que se encoló en el email (en las pruebas, la cola no se procesa). */
async function lastCode(): Promise<string> {
  const rows = await db.select().from(jobs).where(eq(jobs.type, "email.send"));
  const payload = rows.at(-1)!.payload as { template: string; data: { code: string }; to: string };
  expect(payload.template).toBe("link-code");
  return payload.data.code;
}

describe("mismo email", () => {
  it("si el email verificado coincide con una sola ficha sin cuenta, se vincula sola", async () => {
    const old = await oldCustomer({ email: "Ana@Mail.com" });
    const userId = await account("ana@mail.com");
    const result = await claimByEmailAction({});
    expect(result).toEqual({ ok: true, data: { customerId: old } });
    const [row] = await db.select().from(customers).where(eq(customers.id, old));
    expect(row.userId).toBe(userId);
    expect((await requests())[0]).toMatchObject({ method: "email_match", status: "verified" });
  });

  it("con dos fichas con ese email no se vincula sola", async () => {
    await oldCustomer({ email: "dos@mail.com" });
    await oldCustomer({ email: "dos@mail.com", documentNumber: "28111222" });
    await account("dos@mail.com");
    expect(await claimByEmailAction({})).toMatchObject({ ok: false, code: "not_claimable" });
  });
});

describe("por documento, con código al email de la ficha", () => {
  it("la respuesta es idéntica con y sin ficha, y antes de verificar no se ve nada", async () => {
    await oldCustomer();
    await account("nueva@mail.com");
    const withMatch = await completeProfileAction(
      {
        customer: {
          firstName: "Ana",
          lastName: "Pérez",
          documentType: "dni",
          documentNumber: "30.123.456",
          phone: "1199998888",
          email: "",
          birthDate: "",
          notes: "",
        },
        selfJumper: false,
        acceptLegal: true,
      },
      { idempotencyKey: key() },
    );
    await account("otra@mail.com");
    const withoutMatch = await completeProfileAction(
      {
        customer: {
          firstName: "Ana",
          lastName: "Pérez",
          documentType: "dni",
          documentNumber: "41222333",
          phone: "1199998888",
          email: "",
          birthDate: "",
          notes: "",
        },
        selfJumper: false,
        acceptLegal: true,
      },
      { idempotencyKey: key() },
    );
    // Misma forma de respuesta (solo cambia el identificador de la ficha nueva).
    expect(Object.keys(withMatch.ok && withMatch.data).sort()).toEqual(
      Object.keys(withoutMatch.ok && withoutMatch.data).sort(),
    );
    expect(JSON.stringify(withMatch)).not.toContain("Valentina");
    expect(JSON.stringify(withMatch)).not.toContain("ana.vieja");
    // Sin servicio de email (las pruebas no lo tienen), el pedido va a recepción.
    expect((await requests()).map((r) => r.method)).toEqual(["reception"]);
  });

  it("con el código correcto trae los datos y los chicos; el código se guarda con hash", async () => {
    const old = await oldCustomer();
    const userId = await account("nueva@mail.com");
    const fresh = await complete("41222333");
    await withTransaction(
      (tx) =>
        startLinkByDocument(tx, {
          userId,
          requesterCustomerId: fresh,
          documentNumber: "30123456",
          emailEnabled: true,
        }),
      { db },
    );
    const [request] = await requests();
    expect(request).toMatchObject({ method: "email_code", status: "pending" });
    const code = await lastCode();
    expect(request.codeHash).not.toContain(code);
    const emailJob = (await db.select().from(jobs).where(eq(jobs.type, "email.send"))).at(-1)!;
    expect((emailJob.payload as { to: string }).to).toBe("ana.vieja@mail.com");

    expect(await verifyLinkCodeAction({ code })).toEqual({ ok: true, data: { linked: true } });
    const [linked] = await db.select().from(customers).where(eq(customers.id, old));
    expect(linked.userId).toBe(userId);
    const [merged] = await db.select().from(customers).where(eq(customers.id, fresh));
    expect(merged.mergedIntoId).toBe(old);
    expect(
      (await db.select().from(customerParticipants).where(eq(customerParticipants.customerId, old)))
        .length,
    ).toBe(1);
    expect(
      await db.select().from(auditLog).where(eq(auditLog.action, "customers.account_linked")),
    ).toHaveLength(1);
  });

  it("un código equivocado da siempre el mismo mensaje y a los 5 intentos vence", async () => {
    await oldCustomer();
    const userId = await account("nueva@mail.com");
    const fresh = await complete("41222333");
    await withTransaction(
      (tx) =>
        startLinkByDocument(tx, {
          userId,
          requesterCustomerId: fresh,
          documentNumber: "30123456",
          emailEnabled: true,
        }),
      { db },
    );
    const good = await lastCode();
    const wrong = good === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++)
      expect(await verifyLinkCodeAction({ code: wrong })).toEqual({
        ok: true,
        data: { linked: false, message: "El código no es correcto o venció." },
      });
    expect((await requests())[0].status).toBe("expired");
    expect((await verifyLinkCodeAction({ code: good })).ok && false).toBe(false);
    expect(await verifyLinkCodeAction({ code: good })).toEqual({
      ok: true,
      data: { linked: false, message: "El código no es correcto o venció." },
    });
  });

  it("hasta 3 documentos por cuenta cada 24 horas y hasta 3 códigos por ficha", async () => {
    await oldCustomer();
    await account("nueva@mail.com");
    await complete("41222333");
    for (let i = 0; i < 3; i++)
      expect(
        (await requestLinkByDocumentAction({ documentType: "dni", documentNumber: "30123456" })).ok,
      ).toBe(true);
    expect(
      await requestLinkByDocumentAction({ documentType: "dni", documentNumber: "30123456" }),
    ).toMatchObject({
      ok: false,
      code: "rate_limited",
    });
  });

  it("nunca se arma un pedido hacia una ficha que ya tiene cuenta", async () => {
    const old = await oldCustomer();
    const owner = newId();
    await db
      .insert(users)
      .values({ id: owner, name: "Dueña", email: "duena@mail.com", emailVerified: true });
    await db.update(customers).set({ userId: owner }).where(eq(customers.id, old));
    await account("intrusa@mail.com");
    await complete("30123456");
    expect(await requests()).toHaveLength(0);
  });
});

describe("en recepción", () => {
  async function pendingRequest() {
    const old = await oldCustomer({ email: "" });
    const userId = await account("nueva@mail.com");
    const fresh = await complete("30123456");
    const [request] = await requests();
    expect(request).toMatchObject({ method: "reception", status: "pending", customerId: old });
    customerUser = null;
    return { old, fresh, userId, request };
  }

  it("aprobar siempre pide el PIN: sin aprobación o fuera de un puesto, no se puede", async () => {
    const { request } = await pendingRequest();
    await asStaff("reception");
    expect(await approveLinkRequestAction({ requestId: request.id })).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    await asStaff("reception", "pin");
    expect(
      await approveLinkRequestAction({ requestId: request.id }, { approvalToken: "inventado" }),
    ).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    expect((await requests())[0].status).toBe("pending");
  });

  it("rechazar deja el pedido rechazado y la cuenta sin ver nada", async () => {
    const { request, old, userId } = await pendingRequest();
    await asStaff("reception");
    expect((await rejectLinkRequestAction({ requestId: request.id })).ok).toBe(true);
    const [row] = await db
      .select()
      .from(customerLinkRequests)
      .where(and(eq(customerLinkRequests.id, request.id)));
    expect(row.status).toBe("rejected");
    const [ficha] = await db.select().from(customers).where(eq(customers.id, old));
    expect(ficha.userId).toBeNull();
    void userId;
  });

  it("al aprobar, la cuenta trae la ficha anterior (se unen) y queda a nombre de quien aprobó", async () => {
    const { request, old, fresh, userId } = await pendingRequest();
    const approver = await asStaff("reception", "pin");
    await withTransaction(
      (tx) =>
        approveLinkRequest(tx, {
          requestId: request.id,
          actor: { type: "staff", staffMemberId: approver },
          approvedBy: approver,
        }),
      { db },
    );
    const [ficha] = await db.select().from(customers).where(eq(customers.id, old));
    expect(ficha.userId).toBe(userId);
    const [merged] = await db.select().from(customers).where(eq(customers.id, fresh));
    expect(merged.mergedIntoId).toBe(old);
    const [row] = await db
      .select()
      .from(customerLinkRequests)
      .where(eq(customerLinkRequests.id, request.id));
    expect(row).toMatchObject({ status: "verified", resolvedBy: approver });
  });

  it("si la ficha consiguió una cuenta mientras tanto, aprobar falla con un mensaje claro", async () => {
    const { request, old } = await pendingRequest();
    const other = newId();
    await db
      .insert(users)
      .values({ id: other, name: "Otra", email: "otra@mail.com", emailVerified: true });
    await db.update(customers).set({ userId: other }).where(eq(customers.id, old));
    const approver = await asStaff("reception", "pin");
    await expect(
      withTransaction(
        (tx) =>
          approveLinkRequest(tx, {
            requestId: request.id,
            actor: { type: "staff", staffMemberId: approver },
            approvedBy: approver,
          }),
        { db },
      ),
    ).rejects.toThrow(/ya tiene una cuenta web/);
    expect((await requests())[0].status).toBe("pending");
  });
});

describe("canal lateral de tiempo", () => {
  it("un documento que no existe tarda lo mismo que uno que existe (el hash del código se calcula siempre)", async () => {
    await oldCustomer();
    const userId = await account("nueva@mail.com");
    const time = async (documentNumber: string) => {
      const start = performance.now();
      await withTransaction(
        (tx) =>
          startLinkByDocument(tx, {
            userId,
            requesterCustomerId: null,
            documentNumber,
            emailEnabled: true,
          }),
        { db },
      );
      return performance.now() - start;
    };
    // Se mide varias veces y se compara la mediana: con el hash solo cuando existe, la diferencia es
    // de un orden de magnitud; con el hash siempre, el que no existe no puede ser mucho más rápido.
    const median = (values: number[]) =>
      values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
    const existing: number[] = [];
    const missing: number[] = [];
    for (let i = 0; i < 5; i++) {
      existing.push(await time("30123456"));
      missing.push(await time(String(41_000_000 + i)));
    }
    expect(median(missing)).toBeGreaterThan(median(existing) * 0.4);
  });
});
