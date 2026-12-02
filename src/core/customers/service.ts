import { and, eq, isNull, ne } from "drizzle-orm";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { customerParticipants, customers, participants } from "../db/schema";
import { newId } from "../ids";
import { normalizeDocument, normalizeEmail, normalizePhone } from "./normalize";
import type { ChildInput, CustomerInput, ParticipantInput, Relationship } from "./schemas";

/**
 * Operaciones sobre fichas de clientes y sus familias (plan de la etapa 2, paso C1). Reciben la
 * transacción de la acción: todo lo que escriben va junto o no va. No validan permisos ni
 * pertenencia: eso lo hacen las acciones (`authorize` en el sistema interno, la ficha de la sesión
 * en el portal).
 */

export class CustomerError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CustomerError";
  }
}

export type CustomerSource = "reception" | "web" | "import" | "neftis_migration";

const orNull = (value: string | undefined | null) => (value ? value : null);

/** Columnas de la ficha a partir de lo escrito, con sus copias normalizadas. */
export function customerColumns(input: CustomerInput) {
  const phone = input.phone ? normalizePhone(input.phone) : null;
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    documentType: input.documentNumber ? input.documentType : null,
    documentNumber: orNull(input.documentNumber),
    documentNormalized: input.documentNumber ? normalizeDocument(input.documentNumber) : null,
    email: orNull(input.email),
    emailNormalized: input.email ? normalizeEmail(input.email) : null,
    phone: orNull(input.phone),
    phoneNormalized: phone?.value || null,
    birthDate: orNull(input.birthDate),
    notes: orNull(input.notes),
  };
}

/** Columnas de un participante a partir de lo escrito. */
export function participantColumns(input: ParticipantInput) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    birthDate: input.birthDate,
    documentType: input.documentNumber ? input.documentType : null,
    documentNumber: orNull(input.documentNumber),
    documentNormalized: input.documentNumber ? normalizeDocument(input.documentNumber) : null,
    notes: orNull(input.notes),
  };
}

/** Una ficha vigente (sin fusionar ni archivar), o error. */
export async function requireActiveCustomer(db: DbExecutor, customerId: string) {
  const [row] = await db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, customerId),
        isNull(customers.mergedIntoId),
        isNull(customers.archivedAt),
      ),
    )
    .limit(1);
  if (!row) throw new CustomerError("customer_not_found", "Esa ficha ya no existe.");
  return row;
}

/** La relación de un participante con un cliente, o error si no es de su familia. */
export async function requireFamilyMember(
  db: DbExecutor,
  customerId: string,
  participantId: string,
) {
  const [row] = await db
    .select({ link: customerParticipants, participant: participants })
    .from(customerParticipants)
    .innerJoin(participants, eq(participants.id, customerParticipants.participantId))
    .where(
      and(
        eq(customerParticipants.customerId, customerId),
        eq(customerParticipants.participantId, participantId),
        isNull(participants.archivedAt),
        isNull(participants.mergedIntoId),
      ),
    )
    .limit(1);
  if (!row) throw new CustomerError("participant_not_found", "Esa persona no es de esta familia.");
  return row;
}

/** Suma un participante nuevo a la familia de un cliente. */
export async function addParticipantTo(
  db: DbExecutor,
  customerId: string,
  input: ParticipantInput,
  relationship: Relationship,
): Promise<string> {
  const participantId = newId();
  await db.insert(participants).values({ id: participantId, ...participantColumns(input) });
  await db.insert(customerParticipants).values({ customerId, participantId, relationship });
  return participantId;
}

/** El participante que es el mismo adulto (`self`), si lo tiene. */
export async function findSelfParticipant(db: DbExecutor, customerId: string) {
  const [row] = await db
    .select({ participantId: customerParticipants.participantId, linkId: customerParticipants.id })
    .from(customerParticipants)
    .innerJoin(participants, eq(participants.id, customerParticipants.participantId))
    .where(
      and(
        eq(customerParticipants.customerId, customerId),
        eq(customerParticipants.relationship, "self"),
        isNull(participants.archivedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * "También salta" (K5): prendido, crea el participante `self` con los datos del adulto (que tiene que
 * tener su fecha de nacimiento); apagado, saca la relación sin borrar al participante.
 */
export async function setSelfJumper(db: DbExecutor, customerId: string, jumps: boolean) {
  const customer = await requireActiveCustomer(db, customerId);
  const current = await findSelfParticipant(db, customerId);
  if (jumps) {
    if (current) return current.participantId;
    if (!customer.birthDate)
      throw new CustomerError(
        "birth_date_required",
        "Para que también salte, cargá su fecha de nacimiento.",
      );
    return addParticipantTo(
      db,
      customerId,
      {
        firstName: customer.firstName,
        lastName: customer.lastName,
        birthDate: customer.birthDate,
        documentType: (customer.documentType ?? "dni") as ParticipantInput["documentType"],
        documentNumber: customer.documentNumber ?? "",
        notes: "",
      },
      "self",
    );
  }
  if (current) await unlinkParticipant(db, customerId, current.participantId);
  return null;
}

/** Crea la ficha con sus chicos y, si corresponde, su participante `self`, en la misma transacción. */
export async function createCustomer(
  db: DbExecutor,
  params: {
    customer: CustomerInput;
    selfJumper: boolean;
    children: ChildInput[];
    source: CustomerSource;
    userId?: string | null;
  },
): Promise<{ id: string; participantIds: string[] }> {
  const id = newId();
  await db.insert(customers).values({
    id,
    ...customerColumns(params.customer),
    source: params.source,
    userId: params.userId ?? null,
  });
  const participantIds: string[] = [];
  if (params.selfJumper) {
    const selfId = await setSelfJumper(db, id, true);
    if (selfId) participantIds.push(selfId);
  }
  for (const child of params.children)
    participantIds.push(await addParticipantTo(db, id, child.participant, child.relationship));
  return { id, participantIds };
}

/** Edita los datos de la ficha. Si el adulto también salta, su participante se actualiza igual. */
export async function updateCustomer(db: DbExecutor, customerId: string, input: CustomerInput) {
  await requireActiveCustomer(db, customerId);
  await db.update(customers).set(customerColumns(input)).where(eq(customers.id, customerId));
  const self = await findSelfParticipant(db, customerId);
  if (self && input.birthDate)
    await db
      .update(participants)
      .set({
        firstName: input.firstName,
        lastName: input.lastName,
        birthDate: input.birthDate,
        documentType: input.documentNumber ? input.documentType : null,
        documentNumber: input.documentNumber || null,
        documentNormalized: input.documentNumber ? normalizeDocument(input.documentNumber) : null,
      })
      .where(eq(participants.id, self.participantId));
}

/** Edita un participante de la familia. */
export async function updateParticipant(
  db: DbExecutor,
  customerId: string,
  participantId: string,
  input: ParticipantInput,
  relationship?: Relationship,
) {
  await requireActiveCustomer(db, customerId);
  const { link } = await requireFamilyMember(db, customerId, participantId);
  await db
    .update(participants)
    .set(participantColumns(input))
    .where(eq(participants.id, participantId));
  if (relationship && link.relationship !== "self" && relationship !== "self")
    await db
      .update(customerParticipants)
      .set({ relationship })
      .where(eq(customerParticipants.id, link.id));
}

/** Suma a la familia un participante que ya existe en otra (el segundo responsable). */
export async function linkExistingParticipant(
  db: DbExecutor,
  customerId: string,
  participantId: string,
  relationship: Exclude<Relationship, "self">,
) {
  await requireActiveCustomer(db, customerId);
  const [participant] = await db
    .select({ id: participants.id })
    .from(participants)
    .where(
      and(
        eq(participants.id, participantId),
        isNull(participants.archivedAt),
        isNull(participants.mergedIntoId),
      ),
    )
    .limit(1);
  if (!participant) throw new CustomerError("participant_not_found", "Esa persona ya no existe.");
  const [already] = await db
    .select({ id: customerParticipants.id })
    .from(customerParticipants)
    .where(
      and(
        eq(customerParticipants.customerId, customerId),
        eq(customerParticipants.participantId, participantId),
      ),
    )
    .limit(1);
  if (already) throw new CustomerError("already_linked", "Ya es parte de esta familia.");
  await db.insert(customerParticipants).values({ customerId, participantId, relationship });
}

/**
 * Saca a un participante de la familia. Si queda sin ningún responsable, se archiva (no se borra:
 * puede tener firmas). Devuelve si quedó archivado.
 */
export async function unlinkParticipant(
  db: DbExecutor,
  customerId: string,
  participantId: string,
): Promise<{ archived: boolean }> {
  const { link } = await requireFamilyMember(db, customerId, participantId);
  await db.delete(customerParticipants).where(eq(customerParticipants.id, link.id));
  const [other] = await db
    .select({ id: customerParticipants.id })
    .from(customerParticipants)
    .where(
      and(
        eq(customerParticipants.participantId, participantId),
        ne(customerParticipants.customerId, customerId),
      ),
    )
    .limit(1);
  if (other) return { archived: false };
  await db
    .update(participants)
    .set({ archivedAt: nowUtc() })
    .where(eq(participants.id, participantId));
  return { archived: true };
}
