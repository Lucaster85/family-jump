import { describe, expect, it } from "vitest";
import { authorize, AuthorizationError, type AuthContext, type StaffSession } from "./authorize";
import { PERMISSIONS, isPermissionKey } from "./permissions";

const STAFF_ID = "01STAFF0000000000000000001";
const LOC_A = "01LOCATIONA00000000000000A";
const LOC_B = "01LOCATIONB00000000000000B";

function session(overrides: Partial<StaffSession> = {}): StaffSession {
  return {
    staffMemberId: STAFF_ID,
    userId: "01USER00000000000000000001",
    isSuperadmin: false,
    method: "password",
    locationIds: [LOC_A],
    ...overrides,
  };
}

function context(
  options: {
    session?: StaffSession | null;
    permissions?: [string, number | null][];
    modulesOn?: string[];
  } = {},
): AuthContext {
  const permissions = new Map(options.permissions ?? [["settings.manage", null]]);
  return {
    session: options.session === undefined ? session() : options.session,
    getPermissions: async () => permissions,
    isModuleEnabled: async (module) => (options.modulesOn ?? []).includes(module),
  };
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AuthorizationError);
    return (error as AuthorizationError).code;
  }
  return "no rechazó";
}

describe("authorize", () => {
  it("caso feliz: deja pasar a quien tiene el permiso y devuelve quién actúa", async () => {
    const actor = await authorize(context(), "settings.manage");
    expect(actor).toMatchObject({
      actorId: STAFF_ID,
      staffMemberId: STAFF_ID,
      method: "password",
      limit: null,
    });
  });

  it("rechazo 1: sin sesión del personal vigente", async () => {
    expect(await rejection(authorize(context({ session: null }), "settings.manage"))).toBe(
      "no_session",
    );
  });

  it("rechazo 2: el módulo del permiso está apagado (aunque tenga el permiso)", async () => {
    // Se prueba con un permiso de módulo definido a mano: el catálogo de la etapa 0 no tiene módulos.
    (PERMISSIONS as Record<string, unknown>)["test.module"] = {
      group: "Prueba",
      name: "x",
      description: "x",
      module: "bookings",
      hasValue: false,
      allowsPin: true,
      defaultRoles: [],
    };
    try {
      const off = context({ permissions: [["test.module", null]], modulesOn: [] });
      expect(await rejection(authorize(off, "test.module" as never))).toBe("module_off");
      const on = context({ permissions: [["test.module", null]], modulesOn: ["bookings"] });
      await expect(authorize(on, "test.module" as never)).resolves.toBeDefined();
    } finally {
      delete (PERMISSIONS as Record<string, unknown>)["test.module"];
    }
  });

  it("rechazo 3: la persona no tiene el permiso", async () => {
    const ctx = context({ permissions: [["audit.view", null]] });
    expect(await rejection(authorize(ctx, "settings.manage"))).toBe("forbidden");
    expect(await rejection(authorize(context({ permissions: [] }), "settings.manage"))).toBe(
      "forbidden",
    );
  });

  it("el superadmin tiene todos los permisos sin ficha de personal", async () => {
    const root = session({ isSuperadmin: true, staffMemberId: null, locationIds: [] });
    for (const key of Object.keys(PERMISSIONS)) {
      const actor = await authorize(
        context({ session: root, permissions: [], modulesOn: ["cms", "consents", "bookings"] }),
        key as never,
      );
      expect(actor.actorId).toBe(root.userId);
      expect(actor.staffMemberId).toBeNull();
    }
  });

  it("rechazo 4: una sesión con PIN no puede usar un permiso que no lo admite", async () => {
    const pin = session({ method: "pin", userId: null });
    const ctx = context({ session: pin, permissions: [["staff.manage", null]] });
    expect(PERMISSIONS["staff.manage"].allowsPin).toBe(false);
    expect(await rejection(authorize(ctx, "staff.manage"))).toBe("pin_not_allowed");
  });

  it("los permisos de administración no se pueden usar con PIN (D4)", () => {
    for (const key of [
      "staff.manage",
      "web.manage",
      "devices.manage",
      "settings.manage",
      "audit.view",
    ] as const) {
      expect(PERMISSIONS[key].allowsPin).toBe(false);
    }
  });

  it("rechazo 5: la persona no trabaja en la sede indicada", async () => {
    expect(await rejection(authorize(context(), "settings.manage", { locationId: LOC_B }))).toBe(
      "wrong_location",
    );
    await expect(
      authorize(context(), "settings.manage", { locationId: LOC_A }),
    ).resolves.toBeDefined();
  });

  it("el superadmin vale para cualquier sede", async () => {
    const root = session({ isSuperadmin: true, staffMemberId: null, locationIds: [] });
    await expect(
      authorize(context({ session: root }), "settings.manage", { locationId: LOC_B }),
    ).resolves.toBeDefined();
  });

  it("devuelve el tope del permiso cuando lleva valor", async () => {
    const ctx = context({ permissions: [["settings.manage", 25]] });
    expect((await authorize(ctx, "settings.manage")).limit).toBe(25);
  });
});

describe("catálogo de permisos", () => {
  it("tiene los cuatro de D7 con sus roles por defecto, más los de la web, los de clientes y los del catálogo", () => {
    expect(Object.keys(PERMISSIONS).sort()).toEqual([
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
    expect(PERMISSIONS["faq.manage"].defaultRoles).toEqual(["admin", "content_editor"]);
    expect(PERMISSIONS["faq.manage"].module).toBe("cms");
    expect(PERMISSIONS["media.manage"].defaultRoles).toEqual(["admin", "content_editor"]);
    expect(PERMISSIONS["media.manage"].allowsPin).toBe(false);
    expect(PERMISSIONS["web.manage"].defaultRoles).toEqual(["admin", "content_editor"]);
    expect(PERMISSIONS["web.manage"].module).toBe("cms");
    for (const key of ["staff.manage", "settings.manage", "audit.view"] as const) {
      expect(PERMISSIONS[key].defaultRoles).toEqual(["admin"]);
    }
    expect(PERMISSIONS["devices.manage"].defaultRoles).toEqual(["admin", "manager"]);
    // Clientes (etapa 2, K2): recepción los usa desde la tablet con PIN.
    for (const key of ["customers.view", "customers.edit"] as const) {
      expect(PERMISSIONS[key].defaultRoles).toEqual(["admin", "manager", "reception"]);
      expect(PERMISSIONS[key].allowsPin).toBe(true);
      expect(PERMISSIONS[key].module).toBeUndefined();
    }
    expect(PERMISSIONS["consents.collect"]).toMatchObject({
      module: "consents",
      allowsPin: true,
      defaultRoles: ["admin", "manager", "reception"],
    });
    // Textos legales: solo el admin y con ingreso personal.
    for (const key of ["legal.edit", "legal.publish"] as const) {
      expect(PERMISSIONS[key].defaultRoles).toEqual(["admin"]);
      expect(PERMISSIONS[key].allowsPin).toBe(false);
      expect(PERMISSIONS[key].module).toBe("consents");
    }
    // Catálogo (etapa 3, R3): solo el admin, con ingreso personal y sin módulo (es núcleo).
    expect(PERMISSIONS["catalog.manage"]).toMatchObject({
      group: "Catálogo",
      allowsPin: false,
      defaultRoles: ["admin"],
    });
    expect(PERMISSIONS["catalog.manage"].module).toBeUndefined();
    // Reservas (etapa 4, sección 3.1): bloquear franjas, admin y encargado, con PIN.
    expect(PERMISSIONS["bookings.cancel"]).toMatchObject({
      module: "bookings",
      allowsPin: true,
      defaultRoles: ["admin", "manager", "reception"],
    });
    expect(PERMISSIONS["bookings.capacity"]).toMatchObject({
      group: "Reservas",
      module: "bookings",
      allowsPin: true,
      defaultRoles: ["admin", "manager"],
    });
    expect(PERMISSIONS["bookings.create"]).toMatchObject({
      module: "bookings",
      allowsPin: true,
      defaultRoles: ["admin", "manager", "reception"],
    });
    // Pausa rápida de la venta web (RS9): siempre con PIN, admin y encargado, sin módulo.
    expect(PERMISSIONS["catalog.web_pause"]).toMatchObject({
      group: "Catálogo",
      allowsPin: true,
      defaultRoles: ["admin", "manager"],
    });
    // El primer permiso con valor: el tope de descuento por rol.
    expect(PERMISSIONS["bookings.discount"]).toMatchObject({
      module: "bookings",
      hasValue: true,
      allowsPin: true,
      defaultRoles: ["admin", "manager", "reception"],
      defaultValues: { admin: 100, manager: 30, reception: 10 },
    });
    expect(PERMISSIONS["bookings.view"]).toMatchObject({
      group: "Reservas",
      module: "bookings",
      allowsPin: true,
      defaultRoles: ["admin", "manager", "reception"],
    });
    // Zonas y aforo, solo el admin y con ingreso personal.
    expect(PERMISSIONS["bookings.setup"]).toMatchObject({
      group: "Reservas",
      module: "bookings",
      allowsPin: false,
      defaultRoles: ["admin"],
    });
    expect(PERMISSIONS["promotions.manage"]).toMatchObject({
      group: "Catálogo",
      allowsPin: false,
      defaultRoles: ["admin"],
    });
    expect(PERMISSIONS["promotions.manage"].module).toBeUndefined();
  });

  it("cada permiso tiene nombre, descripción y grupo en español", () => {
    for (const definition of Object.values(PERMISSIONS)) {
      expect(definition.name.length).toBeGreaterThan(2);
      expect(definition.description.length).toBeGreaterThan(10);
      expect(definition.group.length).toBeGreaterThan(2);
    }
    expect(isPermissionKey("staff.manage")).toBe(true);
    expect(isPermissionKey("inventado")).toBe(false);
  });
});
