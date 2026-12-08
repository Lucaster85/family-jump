import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { authorize } from "../../src/core/auth/authorize";
import { PERMISSIONS } from "../../src/core/auth/permissions";
import {
  auditLog,
  permissionDefaultsApplied,
  rolePermissions,
  roles,
  staffMembers,
  staffPermissionGrants,
} from "../../src/core/db/schema";
import "../../src/core/lookups/definitions";
import { runLookup } from "../../src/core/lookups";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  archiveRoleAction,
  createRoleAction,
  createStaffMemberAction,
  grantExtraPermissionAction,
  revokeExtraPermissionAction,
  setStaffActiveAction,
  updateRoleAction,
  updateStaffMemberAction,
} from "../../src/modules/staff/actions/staff-actions";
import { whoCanDo } from "../../src/modules/staff/queries/staff";
import { createTestDb, SEED_ROLES, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;

let session: StaffSession | null = null;
let modulesOn: string[] = [];

async function roleId(key: string) {
  const [row] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, key));
  return row.id;
}

/** Crea una persona de un rol con sus permisos efectivos (rol + extras) y la deja como quien actúa. */
async function makeStaff(roleKey: string, name = roleKey, active = true) {
  const id = newId();
  await db.insert(staffMembers).values({
    id,
    firstName: name,
    lastName: "Prueba",
    roleId: await roleId(roleKey),
    isActive: active,
  });
  return id;
}

function actAs(
  staffMemberId: string | null,
  options: { superadmin?: boolean; method?: "password" | "pin" } = {},
) {
  session = {
    staffMemberId,
    userId: options.superadmin ? newId() : null,
    isSuperadmin: Boolean(options.superadmin),
    method: options.method ?? "password",
    locationIds: [],
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  modulesOn = [];
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (m) => modulesOn.includes(m),
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

describe("datos iniciales", () => {
  it("los siete roles de docs/15 existen con su key, nivel y marca de sistema", async () => {
    const rows = await db.select().from(roles);
    expect(rows.map((r) => [r.key, r.level, r.isSystem]).sort()).toEqual(
      SEED_ROLES.map((r) => [r.key, r.level, r.isSystem]).sort(),
    );
    expect(rows.find((r) => r.key === "admin")).toMatchObject({
      level: 90,
      isSystem: true,
      name: "Admin (dueño)",
    });
  });

  it("los permisos por defecto se asignan una sola vez: el admin recibe todos; el encargado y recepción, los suyos (D7 y K2 de la etapa 2)", async () => {
    const byRole = async (key: string) =>
      (
        await db
          .select()
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, await roleId(key)))
      )
        .map((r) => r.permission)
        .sort();
    expect(await byRole("admin")).toEqual([
      "audit.view",
      "bookings.cancel",
      "bookings.capacity",
      "bookings.create",
      "bookings.discount",
      "bookings.setup",
      "bookings.view",
      "catalog.manage",
      "catalog.web_pause",
      "consents.collect",
      "customers.edit",
      "customers.link_approve",
      "customers.merge",
      "customers.view",
      "devices.manage",
      "faq.manage",
      "legal.edit",
      "legal.publish",
      "media.manage",
      "promotions.manage",
      "settings.manage",
      "staff.manage",
      "web.manage",
    ]);
    // Etapa 2 (K2): el encargado suma clientes, firmas y fusión; recepción, clientes, firmas y vínculos.
    expect(await byRole("manager")).toEqual([
      "bookings.cancel",
      "bookings.capacity",
      "bookings.create",
      "bookings.discount",
      "bookings.view",
      "catalog.web_pause",
      "consents.collect",
      "customers.edit",
      "customers.link_approve",
      "customers.merge",
      "customers.view",
      "devices.manage",
    ]);
    expect(await byRole("reception")).toEqual([
      "bookings.cancel",
      "bookings.create",
      "bookings.discount",
      "bookings.view",
      "consents.collect",
      "customers.edit",
      "customers.link_approve",
      "customers.view",
    ]);
    expect(
      (await db.select().from(permissionDefaultsApplied)).map((r) => r.permission).sort(),
    ).toEqual(Object.keys(PERMISSIONS).sort());
  });

  it("si el cliente saca un permiso por defecto, no vuelve a aparecer", async () => {
    const adminId = await roleId("admin");
    await db
      .delete(rolePermissions)
      .where(
        and(eq(rolePermissions.roleId, adminId), eq(rolePermissions.permission, "audit.view")),
      );
    expect(await applyPermissionDefaults(db)).toEqual([]);
    const left = await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, adminId));
    expect(left.map((r) => r.permission)).not.toContain("audit.view");
  });

  it("un permiso nuevo del catálogo se asigna una vez a sus roles por defecto", async () => {
    (PERMISSIONS as Record<string, unknown>)["test.nuevo"] = {
      group: "P",
      name: "x",
      description: "x",
      hasValue: false,
      allowsPin: true,
      defaultRoles: ["manager", "rol_que_no_existe"],
    };
    try {
      expect(await applyPermissionDefaults(db)).toEqual(["test.nuevo"]);
      const manager = await db
        .select()
        .from(rolePermissions)
        .where(
          and(
            eq(rolePermissions.roleId, await roleId("manager")),
            eq(rolePermissions.permission, "test.nuevo"),
          ),
        );
      expect(manager).toHaveLength(1);
      expect(await applyPermissionDefaults(db)).toEqual([]);
    } finally {
      delete (PERMISSIONS as Record<string, unknown>)["test.nuevo"];
    }
  });
});

describe("permiso efectivo", () => {
  it("es el del rol más los extras; en los que llevan valor, el mayor", async () => {
    const id = await makeStaff("manager");
    const own = [
      "bookings.cancel",
      "bookings.capacity",
      "bookings.create",
      "bookings.discount",
      "bookings.view",
      "catalog.web_pause",
      "consents.collect",
      "customers.edit",
      "customers.link_approve",
      "customers.merge",
      "customers.view",
      "devices.manage",
    ];
    expect([...(await getEffectivePermissions(db, id)).keys()].sort()).toEqual(own);

    await db.insert(staffPermissionGrants).values({
      id: newId(),
      staffMemberId: id,
      permission: "audit.view",
      reason: "Revisar cierres",
    });
    expect([...(await getEffectivePermissions(db, id)).keys()].sort()).toEqual(
      ["audit.view", ...own].sort(),
    );

    // Con valor: vale el mayor entre el rol y el extra (permiso de prueba).
    (PERMISSIONS as Record<string, unknown>)["test.tope"] = {
      group: "P",
      name: "x",
      description: "x",
      hasValue: true,
      allowsPin: true,
      defaultRoles: [],
    };
    try {
      await db.insert(rolePermissions).values({
        id: newId(),
        roleId: await roleId("manager"),
        permission: "test.tope",
        value: "10.00",
      });
      await db.insert(staffPermissionGrants).values({
        id: newId(),
        staffMemberId: id,
        permission: "test.tope",
        value: "25.00",
        reason: "Por una semana larga",
      });
      expect((await getEffectivePermissions(db, id)).get("test.tope")).toBe(25);
      await db
        .update(staffPermissionGrants)
        .set({ value: "5.00" })
        .where(eq(staffPermissionGrants.permission, "test.tope"));
      expect((await getEffectivePermissions(db, id)).get("test.tope")).toBe(10);
    } finally {
      delete (PERMISSIONS as Record<string, unknown>)["test.tope"];
    }
  });

  it("una persona inactiva no tiene ningún permiso, y se calcula en cada pedido (sin caché)", async () => {
    const id = await makeStaff("admin");
    expect((await getEffectivePermissions(db, id)).size).toBe(Object.keys(PERMISSIONS).length);
    await db.update(staffMembers).set({ isActive: false }).where(eq(staffMembers.id, id));
    expect((await getEffectivePermissions(db, id)).size).toBe(0);
    await db.update(staffMembers).set({ isActive: true }).where(eq(staffMembers.id, id));
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, await roleId("admin")));
    expect((await getEffectivePermissions(db, id)).size).toBe(0);
  });

  it("quitar un permiso extra deja de autorizar en el pedido siguiente", async () => {
    const admin = await makeStaff("admin");
    const target = await makeStaff("reception", "Recep");
    actAs(admin);
    expect(
      await grantExtraPermissionAction({
        staffMemberId: target,
        permission: "audit.view",
        reason: "Auditar el turno",
      }),
    ).toMatchObject({ ok: true });

    const check = async () => {
      const runtimeSession: StaffSession = {
        staffMemberId: target,
        userId: null,
        isSuperadmin: false,
        method: "password",
        locationIds: [],
      };
      return authorize(
        {
          session: runtimeSession,
          getPermissions: (id) => getEffectivePermissions(db, id),
          isModuleEnabled: async () => true,
        },
        "audit.view",
      );
    };
    await expect(check()).resolves.toBeDefined();
    expect(
      await revokeExtraPermissionAction({ staffMemberId: target, permission: "audit.view" }),
    ).toMatchObject({ ok: true });
    await expect(check()).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("escalada de privilegios", () => {
  it("un encargado no puede asignar el rol admin ni crear a alguien de su mismo nivel", async () => {
    const manager = await makeStaff("manager");
    await db.insert(staffPermissionGrants).values({
      id: newId(),
      staffMemberId: manager,
      permission: "staff.manage",
      reason: "Para las pruebas",
    });
    actAs(manager);
    const input = { firstName: "N", lastName: "P", email: "", locationIds: [] };
    expect(
      await createStaffMemberAction({ ...input, roleId: await roleId("admin") }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await createStaffMemberAction({ ...input, roleId: await roleId("manager") }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await createStaffMemberAction({ ...input, roleId: await roleId("reception") }),
    ).toMatchObject({ ok: true });
    expect((await db.select().from(staffMembers)).filter((s) => s.firstName === "N")).toHaveLength(
      1,
    );
  });

  it("no se puede dar un permiso que no se tiene, ni darse permisos a uno mismo", async () => {
    const manager = await makeStaff("manager");
    await db.insert(staffPermissionGrants).values({
      id: newId(),
      staffMemberId: manager,
      permission: "staff.manage",
      reason: "Para las pruebas",
    });
    const reception = await makeStaff("reception", "Recep");
    actAs(manager);
    // El encargado tiene devices.manage y staff.manage, pero no audit.view.
    expect(
      await grantExtraPermissionAction({
        staffMemberId: reception,
        permission: "audit.view",
        reason: "Lo necesita",
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await grantExtraPermissionAction({
        staffMemberId: reception,
        permission: "devices.manage",
        reason: "Enrola tablets",
      }),
    ).toMatchObject({ ok: true });
    // Darse un permiso a sí mismo.
    expect(
      await grantExtraPermissionAction({
        staffMemberId: manager,
        permission: "devices.manage",
        reason: "Me lo doy",
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await db
        .select()
        .from(staffPermissionGrants)
        .where(eq(staffPermissionGrants.permission, "audit.view")),
    ).toHaveLength(0);
  });

  it("nadie se cambia su propio rol ni edita a alguien de su mismo nivel o superior", async () => {
    const admin = await makeStaff("admin", "Admin");
    const other = await makeStaff("admin", "Otro");
    actAs(admin);
    const base = { firstName: "Admin", lastName: "Prueba", email: "", locationIds: [] as string[] };
    // A sí mismo, cambiándose el rol (a uno menor): rechazado.
    expect(
      await updateStaffMemberAction({ id: admin, ...base, roleId: await roleId("manager") }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    // A otro admin (mismo nivel): rechazado.
    expect(
      await updateStaffMemberAction({ id: other, ...base, roleId: await roleId("manager") }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(await setStaffActiveAction({ id: other, active: false })).toMatchObject({
      ok: false,
      code: "hierarchy",
    });
    // El superadmin (nivel 100) sí puede con un admin.
    actAs(null, { superadmin: true });
    expect(
      await updateStaffMemberAction({ id: other, ...base, roleId: await roleId("manager") }),
    ).toMatchObject({ ok: true });
  });

  it("no se desactiva al último admin activo ni se le saca el rol", async () => {
    const onlyAdmin = await makeStaff("admin", "Único");
    actAs(null, { superadmin: true });
    expect(await setStaffActiveAction({ id: onlyAdmin, active: false })).toMatchObject({
      ok: false,
      code: "hierarchy",
    });
    expect(
      await updateStaffMemberAction({
        id: onlyAdmin,
        firstName: "Único",
        lastName: "Prueba",
        email: "",
        roleId: await roleId("reception"),
        locationIds: [],
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    const second = await makeStaff("admin", "Segundo");
    expect(await setStaffActiveAction({ id: second, active: false })).toMatchObject({ ok: true });
    expect(await setStaffActiveAction({ id: onlyAdmin, active: false })).toMatchObject({
      ok: false,
      code: "hierarchy",
    });
  });

  it("un rol de sistema no se borra ni cambia de nivel, pero sí de nombre", async () => {
    actAs(null, { superadmin: true });
    const admin = await roleId("admin");
    expect(await archiveRoleAction({ id: admin })).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await updateRoleAction({
        id: admin,
        name: "Dueño",
        description: "",
        level: 80,
        permissions: [],
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await updateRoleAction({
        id: admin,
        name: "Dueño del negocio",
        description: "",
        level: 90,
        permissions: [
          { permission: "staff.manage" },
          { permission: "devices.manage" },
          { permission: "settings.manage" },
          { permission: "audit.view" },
        ],
      }),
    ).toMatchObject({ ok: true });
    expect((await db.select().from(roles).where(eq(roles.key, "admin")))[0]).toMatchObject({
      name: "Dueño del negocio",
      level: 90,
      key: "admin",
    });
  });

  it("no se archiva un rol con personas activas", async () => {
    actAs(null, { superadmin: true });
    const created = await createRoleAction({
      key: "supervisor",
      name: "Supervisor",
      description: "",
      level: 40,
      permissions: [],
    });
    expect(created.ok).toBe(true);
    const rid = (created as { data: { id: string } }).data.id;
    const person = newId();
    await db
      .insert(staffMembers)
      .values({ id: person, firstName: "Sup", lastName: "X", roleId: rid });
    expect(await archiveRoleAction({ id: rid })).toMatchObject({ ok: false, code: "hierarchy" });
    await db.update(staffMembers).set({ isActive: false }).where(eq(staffMembers.id, person));
    expect(await archiveRoleAction({ id: rid })).toMatchObject({ ok: true });
  });

  it("un encargado no puede crear un rol de nivel igual o mayor ni con permisos que no tiene", async () => {
    const manager = await makeStaff("manager");
    await db.insert(staffPermissionGrants).values({
      id: newId(),
      staffMemberId: manager,
      permission: "staff.manage",
      reason: "Para las pruebas",
    });
    actAs(manager);
    expect(
      await createRoleAction({
        key: "jefe",
        name: "Jefe",
        description: "",
        level: 80,
        permissions: [],
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await createRoleAction({
        key: "jefe",
        name: "Jefe",
        description: "",
        level: 70,
        permissions: [],
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await createRoleAction({
        key: "ayudante",
        name: "Ayudante",
        description: "",
        level: 20,
        permissions: [{ permission: "audit.view" }],
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
    expect(
      await createRoleAction({
        key: "ayudante",
        name: "Ayudante",
        description: "",
        level: 20,
        permissions: [{ permission: "devices.manage" }],
      }),
    ).toMatchObject({ ok: true });
    // No puede editar el rol manager (su mismo nivel) para darse más permisos.
    expect(
      await updateRoleAction({
        id: await roleId("manager"),
        name: "Encargado",
        description: "",
        level: 70,
        permissions: [{ permission: "devices.manage" }, { permission: "audit.view" }],
      }),
    ).toMatchObject({ ok: false, code: "hierarchy" });
  });

  it("el permiso de administrar el personal es obligatorio: sin él, nada se ejecuta", async () => {
    const reception = await makeStaff("reception");
    actAs(reception);
    expect(
      await createStaffMemberAction({
        firstName: "A",
        lastName: "B",
        email: "",
        roleId: await roleId("kitchen"),
        locationIds: [],
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    actAs(reception, { method: "pin" });
    expect(
      await createRoleAction({
        key: "zzz",
        name: "Zzz",
        description: "",
        level: 5,
        permissions: [],
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });

  it("todo cambio queda en la auditoría; los permisos extra, con su motivo", async () => {
    const admin = await makeStaff("admin");
    const target = await makeStaff("reception", "Recep");
    actAs(admin);
    await grantExtraPermissionAction({
      staffMemberId: target,
      permission: "devices.manage",
      reason: "Enrola las tablets del salón",
    });
    await revokeExtraPermissionAction({ staffMemberId: target, permission: "devices.manage" });
    await createRoleAction({
      key: "auxiliar",
      name: "Auxiliar",
      description: "",
      level: 15,
      permissions: [],
    });
    const log = await db.select().from(auditLog);
    const actions = log.map((l) => l.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "staff.permission_granted",
        "staff.permission_revoked",
        "role.created",
      ]),
    );
    expect(log.find((l) => l.action === "staff.permission_granted")).toMatchObject({
      reason: "Enrola las tablets del salón",
      actorStaffMemberId: admin,
      entityId: target,
    });
  });

  it("el motivo de un permiso extra es obligatorio", async () => {
    actAs(null, { superadmin: true });
    const target = await makeStaff("reception");
    expect(
      await grantExtraPermissionAction({
        staffMemberId: target,
        permission: "audit.view",
        reason: "",
      }),
    ).toMatchObject({ ok: false, code: "invalid_input" });
    expect(
      await grantExtraPermissionAction({
        staffMemberId: target,
        permission: "inventado",
        reason: "motivo",
      }),
    ).toMatchObject({ ok: false, code: "invalid_input" });
  });
});

describe("quién puede hacer esto y lookups", () => {
  it("separa quién lo tiene por su rol y quién por un permiso extra, solo personas activas", async () => {
    const admin = await makeStaff("admin", "Ana");
    await makeStaff("admin", "Inactiva", false);
    const reception = await makeStaff("reception", "Recep");
    await db.insert(staffPermissionGrants).values({
      id: newId(),
      staffMemberId: reception,
      permission: "audit.view",
      reason: "Por el cierre",
    });
    const result = await whoCanDo(db, "audit.view");
    expect(result.byRole.map((p) => p.name)).toEqual(["Ana Prueba"]);
    expect(result.byExtra).toEqual([
      { id: reception, name: "Recep Prueba", reason: "Por el cierre" },
    ]);
    expect(admin).toBeDefined();
  });

  it("el lookup de roles devuelve solo los que quien consulta puede asignar", async () => {
    const manager = await makeStaff("manager");
    const run = (s: StaffSession) =>
      runLookup("roles", { db, session: s, isModuleEnabled: async () => true });
    const names = async (s: StaffSession) =>
      ((await run(s)) as unknown as { items: { name: string; level: number }[] }).items.map(
        (i) => i.name,
      );
    const managerSession: StaffSession = {
      staffMemberId: manager,
      userId: null,
      isSuperadmin: false,
      method: "pin",
      locationIds: [],
    };
    const roleNames = await names(managerSession);
    expect(roleNames).toContain("Recepción");
    expect(roleNames).not.toContain("Encargado");
    expect(roleNames).not.toContain("Admin (dueño)");
    const rootSession: StaffSession = {
      staffMemberId: null,
      userId: newId(),
      isSuperadmin: true,
      method: "password",
      locationIds: [],
    };
    expect(await names(rootSession)).toContain("Admin (dueño)");
  });

  it("el lookup de personas devuelve solo identificador y nombre de las activas, nunca datos de contacto", async () => {
    const id = await makeStaff("reception", "Visible");
    await db
      .update(staffMembers)
      .set({ email: "secreto@ejemplo.com", phone: "11-5555-0000" })
      .where(eq(staffMembers.id, id));
    await makeStaff("reception", "Inactiva", false);
    const rootSession: StaffSession = {
      staffMemberId: null,
      userId: newId(),
      isSuperadmin: true,
      method: "password",
      locationIds: [],
    };
    const result = await runLookup("staff-members", {
      db,
      session: rootSession,
      isModuleEnabled: async () => true,
    });
    const items = (result as { items: Record<string, unknown>[] }).items;
    expect(items).toEqual([{ id, name: "Visible Prueba", active: true }]);
    expect(JSON.stringify(items)).not.toMatch(/secreto|5555/);
  });
});
