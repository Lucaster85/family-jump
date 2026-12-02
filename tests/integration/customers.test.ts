import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { searchCustomers } from "../../src/core/customers";
import {
  customerParticipants,
  customers,
  participants,
  roles,
  staffMembers,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  addParticipantAction,
  createCustomerAction,
  findPossibleDuplicatesAction,
  linkExistingParticipantAction,
  searchCustomersAction,
  searchParticipantsAction,
  setSelfJumperAction,
  unlinkParticipantAction,
  updateCustomerAction,
  updateParticipantAction,
} from "../../src/modules/customers/actions/customer-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;

async function as(roleKey: string, method: "password" | "pin" = "password") {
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
  return id;
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  clearSettingsCache();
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
  await testDb.pool.end();
});

const adult = (over: Record<string, unknown> = {}) => ({
  firstName: "Ana",
  lastName: "Pérez",
  documentType: "dni" as const,
  documentNumber: "30.123.456",
  phone: "+54 9 11 2345-6789",
  email: " Ana@Mail.COM ",
  birthDate: "1988-05-04",
  notes: "",
  ...over,
});
const child = (firstName: string, birthDate = "2019-12-02") => ({
  participant: {
    firstName,
    lastName: "Pérez",
    birthDate,
    documentType: "dni" as const,
    documentNumber: "",
    notes: "",
  },
  relationship: "parent" as const,
});

let keyCounter = 0;
const key = () => `clave-${Date.now()}-${keyCounter++}`;

async function createFamily(
  over: Record<string, unknown> = {},
  kids = [child("Valentina"), child("Tomás", "2021-03-10")],
) {
  const result = await createCustomerAction(
    { customer: adult(over), selfJumper: false, children: kids },
    { idempotencyKey: key() },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

describe("alta de una familia", () => {
  it("carga responsable, chicos y 'También salta' en un solo envío, con los datos normalizados", async () => {
    await as("reception", "pin");
    const result = await createCustomerAction(
      { customer: adult(), selfJumper: true, children: [child("Valentina"), child("Tomás")] },
      { idempotencyKey: key() },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [row] = await db.select().from(customers).where(eq(customers.id, result.data.id));
    expect(row).toMatchObject({
      documentNormalized: "30123456",
      emailNormalized: "ana@mail.com",
      phoneNormalized: "1123456789",
      source: "reception",
    });
    expect(row.createdBy).toBe(session!.staffMemberId);
    const links = await db
      .select()
      .from(customerParticipants)
      .where(eq(customerParticipants.customerId, result.data.id));
    expect(links.map((l) => l.relationship).sort()).toEqual(["parent", "parent", "self"]);
  });

  it("si algo falla a mitad de la carga, no queda nada (el adulto salta sin fecha de nacimiento)", async () => {
    await as("reception");
    const result = await createCustomerAction(
      { customer: adult({ birthDate: "" }), selfJumper: true, children: [child("Valentina")] },
      { idempotencyKey: key() },
    );
    expect(result).toMatchObject({ ok: false, code: "birth_date_required" });
    expect(await db.select().from(customers)).toHaveLength(0);
    expect(await db.select().from(participants)).toHaveLength(0);
    expect(await db.select().from(customerParticipants)).toHaveLength(0);
  });

  it("tocar Guardar dos veces carga una sola familia", async () => {
    await as("reception");
    const input = { customer: adult(), selfJumper: false, children: [child("Valentina")] };
    const idempotencyKey = key();
    const first = await createCustomerAction(input, { idempotencyKey });
    const second = await createCustomerAction(input, { idempotencyKey });
    expect(first).toEqual(second);
    expect(await db.select().from(customers)).toHaveLength(1);
    expect(await db.select().from(participants)).toHaveLength(1);
  });

  it("valida: sin teléfono, email ni documento; DNI corto; chico sin fecha o con fecha futura", async () => {
    await as("reception");
    const noContact = await createCustomerAction(
      {
        customer: adult({ phone: "", email: "", documentNumber: "" }),
        selfJumper: false,
        children: [],
      },
      { idempotencyKey: key() },
    );
    expect(noContact).toMatchObject({ ok: false, code: "invalid_input" });
    const badDni = await createCustomerAction(
      { customer: adult({ documentNumber: "123" }), selfJumper: false, children: [] },
      { idempotencyKey: key() },
    );
    expect(badDni.ok || badDni.fieldErrors?.["customer.documentNumber"]).toBeTruthy();
    expect(badDni.ok).toBe(false);
    const future = await createCustomerAction(
      { customer: adult(), selfJumper: false, children: [child("Valentina", "2099-01-01")] },
      { idempotencyKey: key() },
    );
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.fieldErrors?.["children.0.participant.birthDate"]).toBeDefined();
    expect(await db.select().from(customers)).toHaveLength(0);
  });

  it("un rol sin permiso de clientes no carga ni busca", async () => {
    await as("content_editor");
    const created = await createCustomerAction(
      { customer: adult(), selfJumper: false, children: [] },
      { idempotencyKey: key() },
    );
    expect(created).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await searchCustomersAction({ query: "Ana" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });
});

describe("búsqueda", () => {
  it("encuentra por documento, teléfono (en cualquier formato), email y nombre", async () => {
    await as("reception");
    const id = await createFamily();
    for (const query of [
      "30.123.456",
      "30123456",
      "+54 9 11 2345-6789",
      "011 15 2345 6789",
      "23456789",
      "ana@mail.com",
      "perez",
      "Ana Pérez",
      "Valen Pérez",
    ]) {
      const rows = await searchCustomers(db, query);
      expect(
        rows.map((r) => r.id),
        query,
      ).toEqual([id]);
    }
    expect(await searchCustomers(db, "Rodríguez")).toEqual([]);
  });

  it("devuelve la cantidad de chicos y nunca las notas", async () => {
    await as("reception");
    await createFamily({ notes: "Alérgica al maní" });
    const [row] = await searchCustomers(db, "Ana");
    expect(row.participantCount).toBe(2);
    expect(JSON.stringify(row)).not.toContain("maní");
    const result = await searchCustomersAction({ query: "Ana" });
    expect(JSON.stringify(result)).not.toContain("maní");
  });

  it("no muestra fichas fusionadas ni archivadas", async () => {
    await as("reception");
    const kept = await createFamily();
    const merged = await createFamily({ documentNumber: "30123456" });
    await db.update(customers).set({ mergedIntoId: kept }).where(eq(customers.id, merged));
    expect((await searchCustomers(db, "30123456")).map((r) => r.id)).toEqual([kept]);
  });

  it("primero la coincidencia exacta de documento", async () => {
    await as("reception");
    const byPhone = await createFamily({ documentNumber: "", phone: "11 3012 3456" });
    const byDocument = await createFamily({ documentNumber: "30123456", phone: "", email: "" });
    await db
      .update(customers)
      .set({ phoneNormalized: "4430123456" })
      .where(eq(customers.id, byPhone));
    const ids = (await searchCustomers(db, "30123456")).map((r) => r.id);
    expect(ids[0]).toBe(byDocument);
  });
});

describe("posibles duplicados", () => {
  it("avisa con el mismo documento, email o teléfono, aunque esté escrito distinto", async () => {
    await as("reception");
    const id = await createFamily();
    for (const input of [
      { documentNumber: "30 123 456" },
      { email: "ANA@mail.com" },
      { phone: "011 15 2345 6789" },
    ]) {
      const result = await findPossibleDuplicatesAction(input);
      expect(result.ok && result.data.map((d) => d.id), JSON.stringify(input)).toEqual([id]);
    }
    const none = await findPossibleDuplicatesAction({ phone: "4567-8901" });
    expect(none.ok && none.data).toEqual([]);
    const excluded = await findPossibleDuplicatesAction({
      documentNumber: "30123456",
      excludeId: id,
    });
    expect(excluded.ok && excluded.data).toEqual([]);
  });

  it("un documento repetido no impide guardar (K4)", async () => {
    await as("reception");
    await createFamily();
    await createFamily({ firstName: "Otra" });
    expect(await db.select().from(customers)).toHaveLength(2);
  });
});

describe("familia", () => {
  it("edita datos del responsable y, si salta, su participante", async () => {
    await as("reception");
    const id = await createFamily({}, []);
    expect((await setSelfJumperAction({ customerId: id, jumps: true })).ok).toBe(true);
    const updated = await updateCustomerAction({ id, customer: adult({ firstName: "Anabella" }) });
    expect(updated.ok).toBe(true);
    const [self] = await db.select().from(participants);
    expect(self.firstName).toBe("Anabella");
    expect((await setSelfJumperAction({ customerId: id, jumps: false })).ok).toBe(true);
    expect(await db.select().from(customerParticipants)).toHaveLength(0);
  });

  it("agrega, edita y no deja tocar a un chico de otra familia", async () => {
    await as("reception");
    const mine = await createFamily({}, []);
    const other = await createFamily({ firstName: "Beto", documentNumber: "28111222" }, [
      child("Lola"),
    ]);
    const added = await addParticipantAction({ customerId: mine, child: child("Valentina") });
    expect(added.ok).toBe(true);
    const [lola] = await db.select().from(participants).where(eq(participants.firstName, "Lola"));
    const intruder = await updateParticipantAction({
      customerId: mine,
      participantId: lola.id,
      participant: child("Hackeada").participant,
    });
    expect(intruder).toMatchObject({ ok: false, code: "participant_not_found" });
    const removeOther = await unlinkParticipantAction({ customerId: mine, participantId: lola.id });
    expect(removeOther.ok).toBe(false);
    expect(other).toBeTruthy();
  });

  it("un segundo responsable suma a un chico existente; quitar al único responsable lo archiva", async () => {
    await as("reception");
    const mom = await createFamily({}, [child("Valentina")]);
    const dad = await createFamily(
      { firstName: "Juan", documentNumber: "28111222", email: "", phone: "1144445555" },
      [],
    );
    const found = await searchParticipantsAction({ query: "valen" });
    expect(found.ok && found.data[0].detail).toContain("Ana Pérez");
    const [valen] = await db.select().from(participants);
    expect(
      (await linkExistingParticipantAction({ customerId: dad, participantId: valen.id })).ok,
    ).toBe(true);
    const again = await linkExistingParticipantAction({ customerId: dad, participantId: valen.id });
    expect(again).toMatchObject({ ok: false, code: "already_linked" });

    const first = await unlinkParticipantAction({ customerId: mom, participantId: valen.id });
    expect(first).toEqual({ ok: true, data: { archived: false } });
    const last = await unlinkParticipantAction({ customerId: dad, participantId: valen.id });
    expect(last).toEqual({ ok: true, data: { archived: true } });
    const [row] = await db.select().from(participants).where(eq(participants.id, valen.id));
    expect(row.archivedAt).not.toBeNull();
  });
});
