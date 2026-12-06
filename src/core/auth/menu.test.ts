import { describe, expect, it } from "vitest";
import { ADMIN_MENU, buildMenu } from "./menu";
import { PERMISSIONS } from "./permissions";

const labels = (entries: { label: string }[]) => entries.map((e) => e.label);

describe("menú del sistema interno", () => {
  it("el superadmin ve todo, y la ayuda es el último ítem", () => {
    const menu = buildMenu({ isSuperadmin: true, permissions: new Set(), method: "password" });
    expect(menu).toHaveLength(ADMIN_MENU.length);
    expect(labels(menu).at(-1)).toBe("Ayuda");
  });

  it("se arma con los permisos efectivos: sin permisos solo quedan Mi perfil y la ayuda", () => {
    expect(
      labels(buildMenu({ isSuperadmin: false, permissions: new Map(), method: "password" })),
    ).toEqual(["Mi perfil", "Ayuda"]);
    const manager = buildMenu({
      isSuperadmin: false,
      permissions: new Map([["devices.manage", null]]),
      method: "password",
    });
    expect(labels(manager)).toEqual(["Dispositivos", "Mi perfil", "Ayuda"]);
    const auditor = buildMenu({
      isSuperadmin: false,
      permissions: new Set(["audit.view", "settings.manage"]),
      method: "password",
    });
    expect(labels(auditor)).toContain("Auditoría");
    expect(labels(auditor)).not.toContain("Personal");
  });

  it("en un puesto con PIN no existe ninguna pantalla de administración (D4): solo lo que admite PIN", () => {
    const all = new Set(Object.keys(PERMISSIONS));
    // Etapa 4: el tablero de reservas (primero) y los bloqueos admiten PIN.
    expect(labels(buildMenu({ isSuperadmin: false, permissions: all, method: "pin" }))).toEqual([
      "Reservas",
      "Clientes",
      "Instituciones",
      "Bloqueos",
      "Venta web",
      "Ayuda",
    ]);
    expect(labels(buildMenu({ isSuperadmin: true, permissions: all, method: "pin" }))).toEqual([
      "Reservas",
      "Clientes",
      "Instituciones",
      "Bloqueos",
      "Venta web",
      "Ayuda",
    ]);
  });

  it("«Reservas» es la primera entrada para quien tiene bookings.view (etapa 4, A23)", () => {
    const reception = buildMenu({
      isSuperadmin: false,
      permissions: new Set(["bookings.view", "customers.view"]),
      method: "pin",
      modules: ["bookings"],
    });
    expect(labels(reception)[0]).toBe("Reservas");
    expect(
      labels(
        buildMenu({
          isSuperadmin: false,
          permissions: new Set(["bookings.view", "customers.view"]),
          method: "pin",
          modules: [],
        }),
      ),
    ).not.toContain("Reservas");
  });

  it("la configuración de plataforma es solo del superadmin (y con ingreso personal)", () => {
    const all = new Set(Object.keys(PERMISSIONS));
    const admin = labels(buildMenu({ isSuperadmin: false, permissions: all, method: "password" }));
    expect(admin).toContain("Datos y marca");
    expect(admin).not.toContain("Plataforma");
    expect(
      labels(buildMenu({ isSuperadmin: true, permissions: new Set(), method: "password" })),
    ).toContain("Plataforma");
    expect(
      labels(buildMenu({ isSuperadmin: true, permissions: new Set(), method: "pin" })),
    ).not.toContain("Plataforma");
  });

  it("las entradas de un módulo solo aparecen con el módulo prendido", () => {
    const all = new Set(Object.keys(PERMISSIONS));
    const base = { isSuperadmin: false, permissions: all, method: "password" as const };
    expect(labels(buildMenu({ ...base, modules: ["cms"] }))).toContain("Preguntas frecuentes");
    expect(labels(buildMenu({ ...base, modules: [] }))).not.toContain("Preguntas frecuentes");
    // Sin pasar los módulos no se filtra (compatibilidad con quien no los conoce).
    expect(labels(buildMenu(base))).toContain("Preguntas frecuentes");
  });

  it("cada ítem con permiso apunta a un permiso que existe y las direcciones no se repiten", () => {
    const hrefs = ADMIN_MENU.map((entry) => entry.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const entry of ADMIN_MENU)
      if (entry.permission) expect(PERMISSIONS[entry.permission]).toBeDefined();
  });
});
