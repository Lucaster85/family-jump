import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { StaffSession } from "../../src/core/auth/authorize";
import {
  clearLookups,
  defineLookup,
  LookupDefinitionError,
  runLookup,
} from "../../src/core/lookups";
import { GET } from "../../src/app/api/lookups/[key]/route";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const session: StaffSession = {
  staffMemberId: "01STAFF0000000000000000001",
  userId: null,
  isSuperadmin: false,
  method: "pin",
  locationIds: [],
};
let currentSession: StaffSession | null = session;
let modulesOn: string[] = ["bookings"];

const ROWS = [
  { id: "r1", name: "Encargado", level: 70, secret: "nunca-se-devuelve" },
  { id: "r2", name: "Recepción", level: 30, secret: "nunca-se-devuelve" },
];

beforeEach(() => {
  clearLookups();
  currentSession = session;
  modulesOn = ["bookings"];
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => currentSession,
    getCustomerSession: async () => null,
    getAuthContext: (s) => ({
      session: s,
      getPermissions: async () => new Map(),
      isModuleEnabled: async (m) => modulesOn.includes(m),
    }),
    getClientIp: async () => "127.0.0.1",
  });
  defineLookup({
    key: "roles",
    fields: ["id", "name", "level"],
    query: async ({ q, limit }) =>
      ROWS.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase())).slice(0, limit),
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

const call = (path: string) =>
  GET(new Request(`http://localhost/api/lookups/${path}`), {
    params: Promise.resolve({ key: path.split("?")[0] }),
  });

describe("lookups", () => {
  it("sin sesión del personal devuelve 'no autorizado'", async () => {
    currentSession = null;
    const response = await call("roles");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "No autorizado" });
  });

  it("con sesión (aunque sea con PIN y sin permiso de administrar) devuelve solo los campos declarados", async () => {
    const response = await call("roles");
    expect(response.status).toBe(200);
    const { items } = (await response.json()) as { items: Record<string, unknown>[] };
    expect(items).toHaveLength(2);
    expect(Object.keys(items[0]).sort()).toEqual(["id", "level", "name"]);
    expect(JSON.stringify(items)).not.toContain("nunca-se-devuelve");
  });

  it("admite búsqueda por texto y límite de resultados", async () => {
    const found = (await (await call("roles?q=recep")).json()) as { items: { name: string }[] };
    expect(found.items.map((i) => i.name)).toEqual(["Recepción"]);
    const limited = (await (await call("roles?limit=1")).json()) as { items: unknown[] };
    expect(limited.items).toHaveLength(1);
  });

  it("una clave que no existe devuelve 404", async () => {
    expect((await call("inventado")).status).toBe(404);
  });

  it("si su módulo está apagado, devuelve vacío", async () => {
    defineLookup({
      key: "franjas",
      module: "bookings",
      fields: ["id", "name"],
      query: async () => [{ id: "f1", name: "Sábado" }],
    });
    expect(((await (await call("franjas")).json()) as { items: unknown[] }).items).toHaveLength(1);
    modulesOn = [];
    expect(((await (await call("franjas")).json()) as { items: unknown[] }).items).toEqual([]);
  });

  it("no se puede definir un lookup que devuelva un campo no permitido", () => {
    expect(() =>
      defineLookup({
        key: "clientes",
        fields: ["id", "name", "email" as never],
        query: async () => [],
      }),
    ).toThrow(LookupDefinitionError);
    expect(() =>
      defineLookup({
        key: "montos",
        fields: ["id", "name", "amount" as never],
        query: async () => [],
      }),
    ).toThrow(/amount/);
  });

  it("un lookup tiene que devolver al menos identificador y nombre", () => {
    expect(() =>
      defineLookup({ key: "raro", fields: ["id"] as never, query: async () => [] }),
    ).toThrow(LookupDefinitionError);
  });

  it("runLookup sin sesión no ejecuta la consulta", async () => {
    let ran = false;
    defineLookup({
      key: "espia",
      fields: ["id", "name"],
      query: async () => {
        ran = true;
        return [];
      },
    });
    const result = await runLookup("espia", {
      db,
      session: null,
      isModuleEnabled: async () => true,
    });
    expect(result.status).toBe("unauthorized");
    expect(ran).toBe(false);
  });
});
