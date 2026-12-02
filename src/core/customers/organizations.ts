import { and, asc, desc, eq, isNull, like, ne, or } from "drizzle-orm";
import { z } from "zod";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { billingProfiles, customers, organizations } from "../db/schema";
import { newId } from "../ids";
import { isValidCuit, normalizeCuit } from "./cuit";
import { normalizeEmail } from "./normalize";
import { ORGANIZATION_KINDS, VAT_CONDITIONS } from "./options";
import { CustomerError } from "./service";

export * from "./options";

/** Instituciones y datos de facturación (plan de la etapa 2, paso C2). */

export const MAX_BILLING_PROFILES = 5;

const cuit = z
  .string()
  .trim()
  .refine(isValidCuit, "El CUIT no es válido: revisá los 11 números")
  .transform(normalizeCuit);
const optionalCuit = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((value) => !value || isValidCuit(value), "El CUIT no es válido: revisá los 11 números")
  .transform((value) => (value ? normalizeCuit(value) : ""));
const text = (max: number) => z.string().trim().max(max).optional().default("");

export const organizationInputSchema = z.object({
  name: z.string().trim().min(1, "Falta el nombre").max(150),
  kind: z.enum(ORGANIZATION_KINDS).default("school"),
  taxId: optionalCuit,
  contactName: text(150),
  contactEmail: text(190).refine(
    (value) => !value || z.email().safeParse(value).success,
    "El email no es válido",
  ),
  contactPhone: text(40),
  responsibleCustomerId: z.string().length(26).nullable().default(null),
  notes: text(2000),
});
export type OrganizationInput = z.infer<typeof organizationInputSchema>;

export const billingProfileInputSchema = z.object({
  taxId: cuit,
  legalName: z.string().trim().min(1, "Falta la razón social").max(150),
  vatCondition: z.enum(VAT_CONDITIONS),
  fiscalAddress: z.string().trim().min(1, "Falta el domicilio fiscal").max(250),
  isDefault: z.boolean().default(false),
});
export type BillingProfileInput = z.infer<typeof billingProfileInputSchema>;

export type BillingOwner = { customerId: string } | { organizationId: string };

const orNull = (value: string) => (value ? value : null);

async function checkResponsible(db: DbExecutor, customerId: string | null) {
  if (!customerId) return;
  const [row] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        eq(customers.id, customerId),
        isNull(customers.mergedIntoId),
        isNull(customers.archivedAt),
      ),
    )
    .limit(1);
  if (!row) throw new CustomerError("customer_not_found", "El responsable elegido ya no existe.");
}

function organizationColumns(input: OrganizationInput) {
  return {
    name: input.name,
    kind: input.kind,
    taxId: orNull(input.taxId),
    contactName: orNull(input.contactName),
    contactEmail: input.contactEmail ? normalizeEmail(input.contactEmail) : null,
    contactPhone: orNull(input.contactPhone),
    responsibleCustomerId: input.responsibleCustomerId,
    notes: orNull(input.notes),
  };
}

export async function createOrganization(db: DbExecutor, input: OrganizationInput) {
  await checkResponsible(db, input.responsibleCustomerId);
  const id = newId();
  await db.insert(organizations).values({ id, ...organizationColumns(input) });
  return id;
}

export async function requireActiveOrganization(db: DbExecutor, id: string) {
  const [row] = await db
    .select()
    .from(organizations)
    .where(and(eq(organizations.id, id), isNull(organizations.archivedAt)))
    .limit(1);
  if (!row) throw new CustomerError("organization_not_found", "Esa institución ya no existe.");
  return row;
}

export async function updateOrganization(db: DbExecutor, id: string, input: OrganizationInput) {
  await requireActiveOrganization(db, id);
  await checkResponsible(db, input.responsibleCustomerId);
  await db.update(organizations).set(organizationColumns(input)).where(eq(organizations.id, id));
}

export async function archiveOrganization(db: DbExecutor, id: string) {
  await requireActiveOrganization(db, id);
  await db.update(organizations).set({ archivedAt: nowUtc() }).where(eq(organizations.id, id));
}

/** Instituciones vigentes, por nombre. */
export async function listOrganizations(db: DbExecutor, query = "") {
  const text = query.trim().replace(/[%_\\]/g, "");
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      kind: organizations.kind,
      contactName: organizations.contactName,
      contactPhone: organizations.contactPhone,
    })
    .from(organizations)
    .where(
      and(
        isNull(organizations.archivedAt),
        text
          ? or(like(organizations.name, `${text}%`), like(organizations.name, `% ${text}%`))
          : undefined,
      ),
    )
    .orderBy(asc(organizations.name))
    .limit(100);
}

export async function getOrganizationDetail(db: DbExecutor, id: string) {
  const [row] = await db
    .select({
      organization: organizations,
      responsibleName: customers.firstName,
      responsibleLastName: customers.lastName,
    })
    .from(organizations)
    .leftJoin(customers, eq(customers.id, organizations.responsibleCustomerId))
    .where(and(eq(organizations.id, id), isNull(organizations.archivedAt)))
    .limit(1);
  if (!row) return null;
  return {
    organization: row.organization,
    responsibleLabel: row.responsibleName
      ? `${row.responsibleName} ${row.responsibleLastName}`
      : null,
    billing: await listBillingProfiles(db, { organizationId: id }),
  };
}

function ownerCondition(owner: BillingOwner) {
  return "customerId" in owner
    ? eq(billingProfiles.customerId, owner.customerId)
    : eq(billingProfiles.organizationId, owner.organizationId);
}

async function requireOwner(db: DbExecutor, owner: BillingOwner) {
  if ("customerId" in owner) {
    const [row] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.id, owner.customerId),
          isNull(customers.mergedIntoId),
          isNull(customers.archivedAt),
        ),
      )
      .limit(1);
    if (!row) throw new CustomerError("customer_not_found", "Esa ficha ya no existe.");
  } else {
    await requireActiveOrganization(db, owner.organizationId);
  }
}

/** Datos de facturación vigentes de un dueño: el de por defecto primero. */
export async function listBillingProfiles(db: DbExecutor, owner: BillingOwner) {
  return db
    .select({
      id: billingProfiles.id,
      taxId: billingProfiles.taxId,
      legalName: billingProfiles.legalName,
      vatCondition: billingProfiles.vatCondition,
      fiscalAddress: billingProfiles.fiscalAddress,
      isDefault: billingProfiles.isDefault,
    })
    .from(billingProfiles)
    .where(and(ownerCondition(owner), isNull(billingProfiles.archivedAt)))
    .orderBy(desc(billingProfiles.isDefault), asc(billingProfiles.legalName));
}

/** Deja un solo dato de facturación por defecto: el indicado. */
async function makeDefault(db: DbExecutor, owner: BillingOwner, id: string) {
  await db
    .update(billingProfiles)
    .set({ isDefault: false })
    .where(and(ownerCondition(owner), ne(billingProfiles.id, id)));
  await db.update(billingProfiles).set({ isDefault: true }).where(eq(billingProfiles.id, id));
}

/**
 * Crea o edita datos de facturación (hasta cinco por dueño). El primero queda por defecto; marcar uno
 * por defecto le quita la marca a los demás, en la misma transacción.
 */
export async function saveBillingProfile(
  db: DbExecutor,
  owner: BillingOwner,
  input: BillingProfileInput,
  id?: string,
): Promise<string> {
  await requireOwner(db, owner);
  const existing = await listBillingProfiles(db, owner);
  const values = {
    taxId: input.taxId,
    legalName: input.legalName,
    vatCondition: input.vatCondition,
    fiscalAddress: input.fiscalAddress,
  };
  let profileId: string;
  if (id) {
    if (!existing.some((profile) => profile.id === id))
      throw new CustomerError("billing_not_found", "Esos datos de facturación ya no existen.");
    await db.update(billingProfiles).set(values).where(eq(billingProfiles.id, id));
    profileId = id;
  } else {
    if (existing.length >= MAX_BILLING_PROFILES)
      throw new CustomerError(
        "too_many_billing_profiles",
        `Se pueden guardar hasta ${MAX_BILLING_PROFILES} datos de facturación.`,
      );
    profileId = newId();
    await db.insert(billingProfiles).values({
      id: profileId,
      ...values,
      customerId: "customerId" in owner ? owner.customerId : null,
      organizationId: "organizationId" in owner ? owner.organizationId : null,
    });
  }
  if (input.isDefault || existing.length === 0) await makeDefault(db, owner, profileId);
  return profileId;
}

/** Marca un dato de facturación como el de por defecto. */
export async function setDefaultBillingProfile(db: DbExecutor, owner: BillingOwner, id: string) {
  await requireOwner(db, owner);
  const existing = await listBillingProfiles(db, owner);
  if (!existing.some((profile) => profile.id === id))
    throw new CustomerError("billing_not_found", "Esos datos de facturación ya no existen.");
  await makeDefault(db, owner, id);
}

/** Archiva un dato de facturación; si era el de por defecto, pasa a serlo el siguiente. */
export async function archiveBillingProfile(db: DbExecutor, owner: BillingOwner, id: string) {
  await requireOwner(db, owner);
  const existing = await listBillingProfiles(db, owner);
  const target = existing.find((profile) => profile.id === id);
  if (!target)
    throw new CustomerError("billing_not_found", "Esos datos de facturación ya no existen.");
  await db
    .update(billingProfiles)
    .set({ archivedAt: nowUtc(), isDefault: false })
    .where(eq(billingProfiles.id, id));
  const next = existing.find((profile) => profile.id !== id);
  if (target.isDefault && next) await makeDefault(db, owner, next.id);
}
