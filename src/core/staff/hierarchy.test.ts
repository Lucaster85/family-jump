import { describe, expect, it } from "vitest";
import {
  SUPERADMIN_LEVEL,
  canArchiveRole,
  canEditRoleFields,
  canGrantPermissions,
  canManagePerson,
  canManageRole,
  canRemoveAdmin,
  levelOfActor,
  notSelf,
  validateLevel,
} from "./hierarchy";

describe("jerarquía de roles", () => {
  it("el superadmin vale nivel 100; el resto, el de su rol", () => {
    expect(levelOfActor({ isSuperadmin: true, roleLevel: null })).toBe(SUPERADMIN_LEVEL);
    expect(levelOfActor({ isSuperadmin: false, roleLevel: 70 })).toBe(70);
    expect(levelOfActor({ isSuperadmin: false, roleLevel: null })).toBe(0);
  });

  it("solo se gestionan roles y personas de nivel MENOR al propio", () => {
    expect(canManageRole(70, 30)).toBeNull();
    expect(canManageRole(70, 70)).toMatch(/menor/);
    expect(canManageRole(70, 90)).toMatch(/menor/);
    expect(canManagePerson(90, 70)).toBeNull();
    expect(canManagePerson(70, 70)).toMatch(/menor/);
    expect(canManageRole(100, 90)).toBeNull();
  });

  it("nadie se cambia su propio rol ni se da permisos", () => {
    expect(notSelf("A", "A")).toMatch(/propio/);
    expect(notSelf("A", "B")).toBeNull();
    expect(notSelf(null, "B")).toBeNull();
  });

  it("nadie da un permiso que no tiene ni un tope mayor al suyo", () => {
    const actor = {
      isSuperadmin: false,
      permissions: new Map<string, number | null>([
        ["devices.manage", null],
        ["discount.apply", 20],
      ]),
    };
    expect(canGrantPermissions(actor, [{ permission: "devices.manage" }])).toBeNull();
    expect(canGrantPermissions(actor, [{ permission: "staff.manage" }])).toMatch(/no tenés/);
    expect(canGrantPermissions(actor, [{ permission: "discount.apply", value: 15 }])).toBeNull();
    expect(canGrantPermissions(actor, [{ permission: "discount.apply", value: 30 }])).toMatch(
      /tope/,
    );
    expect(
      canGrantPermissions({ isSuperadmin: true, permissions: new Map() }, [
        { permission: "cualquiera" },
      ]),
    ).toBeNull();
  });

  it("un rol de sistema no se borra ni cambia de nivel o de key; sí de nombre", () => {
    const system = { key: "admin", level: 90, isSystem: true };
    expect(canEditRoleFields(system, { archive: true })).toMatch(/no se puede borrar/);
    expect(canEditRoleFields(system, { level: 80 })).toMatch(/nivel/);
    expect(canEditRoleFields(system, { key: "otro" })).toMatch(/identificador/);
    expect(canEditRoleFields(system, { level: 90 })).toBeNull();
    expect(
      canEditRoleFields({ key: "x", level: 10, isSystem: false }, { archive: true, level: 20 }),
    ).toBeNull();
  });

  it("no se archiva un rol con personas activas ni se deja al negocio sin admin", () => {
    expect(canArchiveRole(2)).toMatch(/personas activas/);
    expect(canArchiveRole(0)).toBeNull();
    expect(canRemoveAdmin(1)).toMatch(/ningún admin/);
    expect(canRemoveAdmin(2)).toBeNull();
  });

  it("el nivel de un rol va de 1 a 99 (el 100 es del superadmin)", () => {
    expect(validateLevel(1)).toBeNull();
    expect(validateLevel(99)).toBeNull();
    expect(validateLevel(0)).not.toBeNull();
    expect(validateLevel(100)).not.toBeNull();
    expect(validateLevel(50.5)).not.toBeNull();
  });
});
