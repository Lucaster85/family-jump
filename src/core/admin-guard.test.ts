import { describe, expect, it } from "vitest";
import { adminAccess, isAdminPath } from "./admin-guard";

describe("guardia de /admin", () => {
  it("reconoce las direcciones del sistema interno", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/personal")).toBe(true);
    expect(isAdminPath("/administrar")).toBe(false);
    expect(isAdminPath("/cuenta")).toBe(false);
  });

  it("todo exige ingreso, salvo el propio ingreso", () => {
    expect(adminAccess("/admin", "production")).toBe("login");
    expect(adminAccess("/admin/personal", "production")).toBe("login");
    expect(adminAccess("/admin/auditoria", "test")).toBe("login");
    expect(adminAccess("/admin/ingresar", "production")).toBe("allow");
  });

  it("la página de muestra de componentes solo está abierta en desarrollo local", () => {
    expect(adminAccess("/admin/_ui", "local")).toBe("allow");
    expect(adminAccess("/admin/_ui", "test")).toBe("login");
    expect(adminAccess("/admin/_ui", "production")).toBe("login");
  });
});
