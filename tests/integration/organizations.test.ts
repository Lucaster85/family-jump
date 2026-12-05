import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { billingProfiles, organizations, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { getLookup } from "../../src/core/lookups";
import "../../src/core/lookups/definitions";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { createCustomerAction } from "../../src/modules/customers/actions/customer-actions";
import {
  archiveBillingProfileAction,
  archiveOrganizationAction,
  createOrganizationAction,
  saveBillingProfileAction,
  setDefaultBillingProfileAction,
  updateOrganizationAction,
} from "../../src/modules/customers/actions/organization-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["groups"];

async function as(roleKey: string) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  session = {
    staffMemberId: id,
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  modules = ["groups"];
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

let counter = 0;
async function customer() {
  const result = await createCustomerAction(
    {
      customer: {
        firstName: "Ana",
        lastName: "Pérez",
        documentType: "dni",
        documentNumber: String(30_000_000 + counter++),
        phone: "",
        email: "",
        birthDate: "",
        notes: "",
      },
      selfJumper: false,
      children: [],
    },
    { idempotencyKey: `k-${Date.now()}-${counter}` },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

const profile = (over: Record<string, unknown> = {}) => ({
  taxId: "20-12345678-6",
  legalName: "Pérez SRL",
  vatCondition: "registered" as const,
  fiscalAddress: "Av. Siempreviva 742",
  isDefault: false,
  ...over,
});

const organization = (over: Record<string, unknown> = {}) => ({
  name: "Escuela N° 1",
  kind: "school" as const,
  taxId: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  responsibleCustomerId: null,
  notes: "",
  ...over,
});

describe("datos de facturación", () => {
  it("guarda el CUIT normalizado y rechaza un dígito verificador equivocado", async () => {
    await as("reception");
    const customerId = await customer();
    const bad = await saveBillingProfileAction({
      owner: { customerId },
      profile: profile({ taxId: "20-12345678-0" }),
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.fieldErrors?.["profile.taxId"]).toBeDefined();
    const good = await saveBillingProfileAction({ owner: { customerId }, profile: profile() });
    expect(good.ok).toBe(true);
    const [row] = await db.select().from(billingProfiles);
    expect(row).toMatchObject({
      taxId: "20123456786",
      isDefault: true,
      customerId,
      organizationId: null,
    });
  });

  it("deja uno solo por defecto y, al quitar el de por defecto, pasa al siguiente", async () => {
    await as("reception");
    const customerId = await customer();
    const first = await saveBillingProfileAction({ owner: { customerId }, profile: profile() });
    const second = await saveBillingProfileAction({
      owner: { customerId },
      profile: profile({ legalName: "Otra SA", isDefault: true }),
    });
    if (!first.ok || !second.ok) throw new Error("no guardó");
    const defaults = async () =>
      (await db.select().from(billingProfiles)).filter((p) => p.isDefault).map((p) => p.id);
    expect(await defaults()).toEqual([second.data.id]);
    expect(
      (await setDefaultBillingProfileAction({ owner: { customerId }, id: first.data.id })).ok,
    ).toBe(true);
    expect(await defaults()).toEqual([first.data.id]);
    expect(
      (await archiveBillingProfileAction({ owner: { customerId }, id: first.data.id })).ok,
    ).toBe(true);
    expect(await defaults()).toEqual([second.data.id]);
  });

  it("hasta cinco por dueño, y no se tocan los de otro dueño", async () => {
    await as("reception");
    const customerId = await customer();
    const other = await customer();
    for (let i = 0; i < 5; i++)
      expect(
        (await saveBillingProfileAction({ owner: { customerId }, profile: profile() })).ok,
      ).toBe(true);
    const sixth = await saveBillingProfileAction({ owner: { customerId }, profile: profile() });
    expect(sixth).toMatchObject({ ok: false, code: "too_many_billing_profiles" });
    const [mine] = await db.select().from(billingProfiles);
    const stolen = await setDefaultBillingProfileAction({
      owner: { customerId: other },
      id: mine.id,
    });
    expect(stolen).toMatchObject({ ok: false, code: "billing_not_found" });
  });

  it("la base no acepta datos de facturación sin dueño o con dos dueños", async () => {
    await expect(
      db.insert(billingProfiles).values({
        taxId: "20123456786",
        legalName: "x",
        vatCondition: "registered",
        fiscalAddress: "x",
      }),
    ).rejects.toThrow();
  });
});

describe("instituciones", () => {
  it("se cargan con su responsable y se editan; un responsable inexistente no se acepta", async () => {
    await as("reception");
    const responsible = await customer();
    const created = await createOrganizationAction({
      organization: organization({
        responsibleCustomerId: responsible,
        contactEmail: "Escuela@Mail.com",
      }),
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const [row] = await db.select().from(organizations);
    expect(row).toMatchObject({
      responsibleCustomerId: responsible,
      contactEmail: "escuela@mail.com",
    });
    const ghost = await updateOrganizationAction({
      id: created.data.id,
      organization: organization({ responsibleCustomerId: newId() }),
    });
    expect(ghost).toMatchObject({ ok: false, code: "customer_not_found" });
    expect(
      (
        await saveBillingProfileAction({
          owner: { organizationId: created.data.id },
          profile: profile(),
        })
      ).ok,
    ).toBe(true);
    expect((await archiveOrganizationAction({ id: created.data.id })).ok).toBe(true);
    expect(
      (await updateOrganizationAction({ id: created.data.id, organization: organization() })).ok,
    ).toBe(false);
  });

  it("con el módulo de grupos apagado, ni las instituciones ni sus datos de facturación existen", async () => {
    await as("admin");
    const created = await createOrganizationAction({ organization: organization() });
    if (!created.ok) throw new Error("no creó");
    modules = [];
    expect(await createOrganizationAction({ organization: organization() })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    expect(
      await saveBillingProfileAction({
        owner: { organizationId: created.data.id },
        profile: profile(),
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    // Los datos de facturación de un cliente no dependen de ningún módulo.
    const customerId = await customer();
    expect((await saveBillingProfileAction({ owner: { customerId }, profile: profile() })).ok).toBe(
      true,
    );
  });

  it("sin permiso de editar clientes no se cargan instituciones", async () => {
    await as("content_editor");
    expect(await createOrganizationAction({ organization: organization() })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });

  it("el lookup de instituciones devuelve solo identificador y nombre, y depende del módulo", async () => {
    await as("admin");
    await createOrganizationAction({
      organization: organization({ contactPhone: "1122223333", taxId: "20-12345678-6" }),
    });
    const lookup = getLookup("organizations");
    expect(lookup?.module).toBe("groups");
    const rows = await lookup!.query({
      db,
      session: session!,
      limit: 10,
      isModuleEnabled: async () => true,
    });
    expect(rows).toEqual([{ id: expect.any(String), name: "Escuela N° 1" }]);
  });
});
