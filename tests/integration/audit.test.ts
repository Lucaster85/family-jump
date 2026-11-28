import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as auditModule from "../../src/core/audit";
import {
  audit,
  getAuditEntry,
  listAuditActions,
  listAuditLog,
  AUDIT_PAGE_SIZE,
} from "../../src/core/audit";
import { auditLog, settings } from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const STAFF = newId();
const USER = newId();

beforeEach(async () => {
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("auditoría", () => {
  it("un cambio auditado deja su fila con el antes y el después", async () => {
    await withTransaction(
      async (tx) => {
        await tx
          .insert(settings)
          .values({ id: newId(), scope: "business", key: "identity", value: { name: "Nuevo" } });
        await audit(tx, {
          actor: { type: "staff", staffMemberId: STAFF },
          action: "settings.changed",
          entityType: "setting",
          entityId: null,
          before: { name: "Viejo" },
          after: { name: "Nuevo" },
          reason: "Cambio de nombre",
          ip: "203.0.113.4",
        });
      },
      { db },
    );
    const [entry] = await db.select().from(auditLog);
    expect(entry).toMatchObject({
      actorType: "staff",
      actorStaffMemberId: STAFF,
      actorUserId: null,
      action: "settings.changed",
      before: { name: "Viejo" },
      after: { name: "Nuevo" },
      reason: "Cambio de nombre",
      ip: "203.0.113.4",
    });
    expect(entry.createdAt).toBeInstanceOf(Date);
  });

  it("va en la misma transacción: si el cambio falla, no queda auditoría", async () => {
    await expect(
      withTransaction(
        async (tx) => {
          await audit(tx, { actor: { type: "system" }, action: "x.y", entityType: "x" });
          throw new Error("el cambio falló");
        },
        { db },
      ),
    ).rejects.toThrow("el cambio falló");
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it("y si la auditoría falla, tampoco queda el cambio", async () => {
    await expect(
      withTransaction(
        async (tx) => {
          await tx.insert(settings).values({ id: newId(), scope: "business", key: "x", value: 1 });
          await audit(tx, { actor: { type: "system" }, action: "a".repeat(200), entityType: "x" }); // excede la columna
        },
        { db },
      ),
    ).rejects.toThrow();
    expect(await db.select().from(settings)).toHaveLength(0);
  });

  it("nunca guarda contraseñas, PIN, claves ni códigos", async () => {
    await withTransaction(
      async (tx) => {
        await audit(tx, {
          actor: { type: "superadmin", userId: USER },
          action: "staff.created",
          entityType: "staff_member",
          before: null,
          after: {
            name: "Ana",
            temporaryPassword: "Hola-1234",
            pin: "4321",
            twoFactor: { secret: "ABC", backupCodes: ["1", "2"] },
          },
        });
      },
      { db },
    );
    const [entry] = await db.select().from(auditLog);
    const text = JSON.stringify(entry);
    expect(text).not.toMatch(/Hola-1234|4321|"ABC"/);
    expect((entry.after as { name: string }).name).toBe("Ana");
    expect(entry.actorUserId).toBe(USER);
    expect(entry.actorType).toBe("superadmin");
  });

  it("registra a quien autorizó con su PIN y el tipo de actor", async () => {
    const approver = newId();
    await withTransaction(
      async (tx) => {
        await audit(tx, {
          actor: { type: "staff", staffMemberId: STAFF },
          authorizedByStaffMemberId: approver,
          action: "discount.authorized",
          entityType: "sale",
        });
        await audit(tx, {
          actor: { type: "customer", userId: USER },
          action: "account.deleted",
          entityType: "user",
        });
        await audit(tx, { actor: { type: "system" }, action: "job.cleanup", entityType: "job" });
      },
      { db },
    );
    const rows = await db.select().from(auditLog).orderBy(auditLog.createdAt);
    expect(rows.map((r) => r.actorType).sort()).toEqual(["customer", "staff", "system"]);
    expect(rows.find((r) => r.action === "discount.authorized")?.authorizedByStaffMemberId).toBe(
      approver,
    );
  });

  it("no existen funciones para modificar o borrar la auditoría", () => {
    const names = Object.keys(auditModule).join(" ").toLowerCase();
    expect(names).not.toMatch(/update|delete|remove|purge|edit/);
    expect(Object.keys(auditModule).sort()).toEqual(
      [
        "AUDIT_PAGE_SIZE",
        "REDACTED",
        "audit",
        "auditActorOf",
        "getAuditEntry",
        "listAuditActions",
        "listAuditLog",
        "redactSensitive",
      ].sort(),
    );
  });

  it("la tabla no tiene updated_at (nunca se modifica)", async () => {
    const [rows] = await testDb.pool.query("SHOW COLUMNS FROM audit_log");
    const columns = (rows as { Field: string }[]).map((r) => r.Field);
    expect(columns).not.toContain("updated_at");
    expect(columns).toContain("created_at");
  });
});

describe("consulta de la auditoría", () => {
  async function seed() {
    for (let n = 0; n < 25; n++) {
      await withTransaction(
        async (tx) => {
          await audit(tx, {
            actor:
              n % 2 === 0
                ? { type: "staff", staffMemberId: STAFF }
                : { type: "customer", userId: USER },
            action: n % 5 === 0 ? "staff.role_changed" : "settings.changed",
            entityType: "x",
          });
        },
        { db },
      );
    }
  }

  it("lista por fecha, la más reciente primero, paginada", async () => {
    await seed();
    const first = await listAuditLog(db);
    expect(first.total).toBe(25);
    expect(first.rows).toHaveLength(AUDIT_PAGE_SIZE);
    expect(first.pageCount).toBe(2);
    const second = await listAuditLog(db, { page: 2 });
    expect(second.rows).toHaveLength(5);
    const dates = first.rows.map((r) => r.createdAt.getTime());
    expect([...dates].sort((a, b) => b - a)).toEqual(dates);
  });

  it("filtra por persona y por acción", async () => {
    await seed();
    expect((await listAuditLog(db, { actorId: STAFF })).total).toBe(13);
    expect((await listAuditLog(db, { actorId: USER })).total).toBe(12);
    expect((await listAuditLog(db, { action: "staff.role_changed" })).total).toBe(5);
    expect((await listAuditLog(db, { actorId: STAFF, action: "staff.role_changed" })).total).toBe(
      3,
    );
    expect(await listAuditActions(db)).toEqual(["settings.changed", "staff.role_changed"]);
  });

  it("filtra por rango de fechas y devuelve el detalle", async () => {
    await seed();
    const [any] = (await listAuditLog(db)).rows;
    expect((await listAuditLog(db, { from: new Date(Date.now() + 3_600_000) })).total).toBe(0);
    expect((await listAuditLog(db, { to: new Date(Date.now() + 3_600_000) })).total).toBe(25);
    expect((await getAuditEntry(db, any.id))?.id).toBe(any.id);
    expect(await getAuditEntry(db, newId())).toBeNull();
    expect(await db.select().from(auditLog).where(eq(auditLog.id, any.id))).toHaveLength(1);
  });
});
