import { and, asc, eq, inArray, isNull, notInArray } from "drizzle-orm";
import type { AnyMySqlColumn, MySqlTable } from "drizzle-orm/mysql-core";
import { audit, type AuditActor } from "../audit";
import { nowUtc } from "../dates";
import type { Transaction } from "../db/client";
import {
  billingProfiles,
  bookingParticipants,
  bookings,
  consentSignatureParticipants,
  consentSignatures,
  customerLinkRequests,
  customerParticipants,
  customers,
  marketingConsents,
  organizations,
  participants,
} from "../db/schema";
import { CustomerError } from "./service";

/**
 * Fusión de fichas duplicadas y de participantes repetidos (plan de la etapa 2, paso C8). La decide
 * siempre una persona; todo va en una sola transacción (`09`, 2.8).
 *
 * Las referencias a una ficha o a un participante están en estas listas. Una prueba estructural
 * recorre el esquema y falla si una clave foránea a `customers.id` o a `participants.id` no figura:
 * cada etapa que suma una tabla que apunta a un cliente (reservas, ventas…) la agrega acá.
 */
export interface Reference {
  table: MySqlTable;
  column: AnyMySqlColumn;
  /** Nombre "tabla.columna", para la prueba estructural y la auditoría. */
  name: string;
}

const ref = (table: MySqlTable, column: AnyMySqlColumn, name: string): Reference => ({
  table,
  column,
  name,
});

export const CUSTOMER_REFERENCES: readonly Reference[] = [
  ref(customerParticipants, customerParticipants.customerId, "customer_participants.customer_id"),
  ref(billingProfiles, billingProfiles.customerId, "billing_profiles.customer_id"),
  ref(organizations, organizations.responsibleCustomerId, "organizations.responsible_customer_id"),
  ref(consentSignatures, consentSignatures.customerId, "consent_signatures.customer_id"),
  ref(marketingConsents, marketingConsents.customerId, "marketing_consents.customer_id"),
  ref(customerLinkRequests, customerLinkRequests.customerId, "customer_link_requests.customer_id"),
  ref(
    customerLinkRequests,
    customerLinkRequests.requesterCustomerId,
    "customer_link_requests.requester_customer_id",
  ),
  // Etapa 4 (RS4): la reserva sí se mueve (las ventas no: ver MERGE_EXEMPT_REFERENCES).
  ref(bookings, bookings.customerId, "bookings.customer_id"),
];

export const PARTICIPANT_REFERENCES: readonly Reference[] = [
  ref(
    customerParticipants,
    customerParticipants.participantId,
    "customer_participants.participant_id",
  ),
  ref(
    consentSignatureParticipants,
    consentSignatureParticipants.participantId,
    "consent_signature_participants.participant_id",
  ),
  // Etapa 4 (RS4): si los dos chicos están en la misma reserva, la fila del descartado se borra.
  ref(
    bookingParticipants,
    bookingParticipants.participantId,
    "booking_participants.participant_id",
  ),
];

/**
 * Las claves foráneas que la fusión trata aparte: las que marcan la fusión y las que **no se mueven**.
 * `sales.customer_id`: las ventas guardan el cliente tal como era (foto del momento) y no se modifican
 * (libro que solo se agrega; aprobado el 2026-12-05, etapa 4, nota de RS3). El historial de compras de
 * un cliente se arma por sus reservas y por las fichas fusionadas en él (`merged_into_id`).
 */
export const MERGE_EXEMPT_REFERENCES = [
  "customers.merged_into_id",
  "participants.merged_into_id",
  "sales.customer_id",
];

const joinNotes = (kept: string | null, other: string | null) =>
  other ? (kept ? `${kept}\n— de la ficha unida: ${other}` : other) : kept;

/** Bloquea las dos filas en orden de identificador (dos fusiones cruzadas no se traban para siempre). */
async function lockCustomers(tx: Transaction, ids: [string, string]) {
  return tx
    .select()
    .from(customers)
    .where(inArray(customers.id, ids))
    .orderBy(asc(customers.id))
    .for("update");
}

export interface MergeResult {
  survivorId: string;
  moved: Record<string, number>;
}

/**
 * Une la ficha descartada en la que sobrevive: completa los datos vacíos, junta las notas, pasa la
 * cuenta web (si la tiene solo la descartada), mueve chicos, firmas, facturación, comunicaciones e
 * instituciones, y deja la descartada apuntando a la otra. Dos fichas con cuenta web no se unen.
 */
export async function mergeCustomers(
  tx: Transaction,
  params: { survivorId: string; discardedId: string; actor: AuditActor; reason?: string },
): Promise<MergeResult> {
  const { survivorId, discardedId } = params;
  if (survivorId === discardedId)
    throw new CustomerError("same_customer", "Elegí dos fichas distintas.");
  const rows = await lockCustomers(tx, [survivorId, discardedId]);
  const survivor = rows.find((row) => row.id === survivorId);
  const discarded = rows.find((row) => row.id === discardedId);
  if (!survivor || !discarded)
    throw new CustomerError("customer_not_found", "Alguna de las fichas ya no existe.");
  if (
    survivor.mergedIntoId ||
    discarded.mergedIntoId ||
    survivor.archivedAt ||
    discarded.archivedAt
  )
    throw new CustomerError("already_merged", "Alguna de las fichas ya se unió con otra.");
  if (survivor.userId && discarded.userId)
    throw new CustomerError(
      "both_have_accounts",
      "Las dos fichas tienen cuenta web: no se pueden unir. Cada cuenta es de una persona.",
    );

  // La cuenta web pasa a la que queda (primero se libera, por la clave única).
  const userId = survivor.userId ?? discarded.userId;
  if (discarded.userId)
    await tx.update(customers).set({ userId: null }).where(eq(customers.id, discarded.id));

  await tx
    .update(customers)
    .set({
      userId,
      documentType: survivor.documentNumber ? survivor.documentType : discarded.documentType,
      documentNumber: survivor.documentNumber ?? discarded.documentNumber,
      documentNormalized: survivor.documentNumber
        ? survivor.documentNormalized
        : discarded.documentNormalized,
      email: survivor.email ?? discarded.email,
      emailNormalized: survivor.email ? survivor.emailNormalized : discarded.emailNormalized,
      phone: survivor.phone ?? discarded.phone,
      phoneNormalized: survivor.phone ? survivor.phoneNormalized : discarded.phoneNormalized,
      birthDate: survivor.birthDate ?? discarded.birthDate,
      importedPoints: survivor.importedPoints ?? discarded.importedPoints,
      notes: joinNotes(survivor.notes, discarded.notes),
    })
    .where(eq(customers.id, survivor.id));

  const moved: Record<string, number> = {};

  // Chicos: si los dos tenían al mismo, queda una sola relación.
  const survivorLinks = await tx
    .select({
      participantId: customerParticipants.participantId,
      relationship: customerParticipants.relationship,
    })
    .from(customerParticipants)
    .where(eq(customerParticipants.customerId, survivor.id));
  const discardedLinks = await tx
    .select()
    .from(customerParticipants)
    .where(eq(customerParticipants.customerId, discarded.id));
  let linksMoved = 0;
  for (const link of discardedLinks) {
    if (survivorLinks.some((own) => own.participantId === link.participantId))
      await tx.delete(customerParticipants).where(eq(customerParticipants.id, link.id));
    else {
      await tx
        .update(customerParticipants)
        .set({ customerId: survivor.id })
        .where(eq(customerParticipants.id, link.id));
      linksMoved += 1;
    }
  }
  moved["customer_participants.customer_id"] = linksMoved;

  // Facturación: la que queda conserva su "por defecto".
  const survivorHasDefault =
    (
      await tx
        .select({ id: billingProfiles.id })
        .from(billingProfiles)
        .where(
          and(
            eq(billingProfiles.customerId, survivor.id),
            eq(billingProfiles.isDefault, true),
            isNull(billingProfiles.archivedAt),
          ),
        )
        .limit(1)
    ).length > 0;
  if (survivorHasDefault)
    await tx
      .update(billingProfiles)
      .set({ isDefault: false })
      .where(eq(billingProfiles.customerId, discarded.id));

  // El resto de las referencias se mueve tal cual.
  for (const reference of CUSTOMER_REFERENCES) {
    if (reference.name === "customer_participants.customer_id") continue;
    const [result] = await tx
      .update(reference.table)
      .set({ [propertyOf(reference)]: survivor.id } as never)
      .where(eq(reference.column, discarded.id));
    moved[reference.name] = (result as unknown as { affectedRows: number }).affectedRows;
  }

  const now = nowUtc();
  await tx
    .update(customers)
    .set({ mergedIntoId: survivor.id, mergedAt: now, archivedAt: now })
    .where(eq(customers.id, discarded.id));

  // Si quedaron dos "también salta" (el mismo adulto cargado dos veces), se unen.
  const selves = await tx
    .select({ participantId: customerParticipants.participantId })
    .from(customerParticipants)
    .innerJoin(participants, eq(participants.id, customerParticipants.participantId))
    .where(
      and(
        eq(customerParticipants.customerId, survivor.id),
        eq(customerParticipants.relationship, "self"),
        isNull(participants.mergedIntoId),
      ),
    )
    .orderBy(asc(customerParticipants.createdAt));
  if (selves.length > 1)
    for (const extra of selves.slice(1))
      await mergeParticipants(tx, {
        survivorId: selves[0].participantId,
        discardedId: extra.participantId,
        actor: params.actor,
        skipAudit: true,
      });

  // Auditoría: qué se movió (identificadores y cantidades, NUNCA las notas).
  await audit(tx, {
    actor: params.actor,
    action: "customers.merged",
    entityType: "customer",
    entityId: survivor.id,
    before: { discardedId: discarded.id, discardedHadAccount: Boolean(discarded.userId) },
    after: { survivorId: survivor.id, moved },
    reason: params.reason ?? null,
  });
  return { survivorId: survivor.id, moved };
}

/** Nombre de la propiedad de Drizzle de una columna (para armar el `set`). */
function propertyOf(reference: Reference): string {
  const columns = (reference.table as unknown as Record<string, AnyMySqlColumn>) ?? {};
  for (const [key, value] of Object.entries(columns)) if (value === reference.column) return key;
  throw new Error(`No se encontró la columna de ${reference.name}`);
}

/**
 * Une dos participantes repetidos de una misma familia (tienen que compartir al menos un responsable):
 * mueve sus relaciones y sus firmas, completa los datos vacíos y marca el descartado. Las firmas guardan
 * su copia de los datos, así que la evidencia no cambia; la cobertura suma las firmas de los dos.
 */
export async function mergeParticipants(
  tx: Transaction,
  params: { survivorId: string; discardedId: string; actor: AuditActor; skipAudit?: boolean },
): Promise<MergeResult> {
  const { survivorId, discardedId } = params;
  if (survivorId === discardedId)
    throw new CustomerError("same_participant", "Elegí dos personas distintas.");
  const rows = await tx
    .select()
    .from(participants)
    .where(inArray(participants.id, [survivorId, discardedId]))
    .orderBy(asc(participants.id))
    .for("update");
  const survivor = rows.find((row) => row.id === survivorId);
  const discarded = rows.find((row) => row.id === discardedId);
  if (!survivor || !discarded || survivor.mergedIntoId || discarded.mergedIntoId)
    throw new CustomerError("participant_not_found", "Alguna de las personas ya no existe.");

  const survivorLinks = await tx
    .select()
    .from(customerParticipants)
    .where(eq(customerParticipants.participantId, survivor.id));
  const discardedLinks = await tx
    .select()
    .from(customerParticipants)
    .where(eq(customerParticipants.participantId, discarded.id));
  const shared = discardedLinks.some((link) =>
    survivorLinks.some((own) => own.customerId === link.customerId),
  );
  if (!shared)
    throw new CustomerError("not_same_family", "Solo se unen dos personas de la misma familia.");

  let linksMoved = 0;
  for (const link of discardedLinks) {
    if (survivorLinks.some((own) => own.customerId === link.customerId))
      await tx.delete(customerParticipants).where(eq(customerParticipants.id, link.id));
    else {
      await tx
        .update(customerParticipants)
        .set({ participantId: survivor.id })
        .where(eq(customerParticipants.id, link.id));
      linksMoved += 1;
    }
  }

  // Reservas (etapa 4, RS4): el que queda pasa a las reservas del descartado; si los dos estaban en la
  // misma reserva, la fila del descartado se borra antes de mover.
  const survivorBookings = (
    await tx
      .select({ bookingId: bookingParticipants.bookingId })
      .from(bookingParticipants)
      .where(eq(bookingParticipants.participantId, survivor.id))
  ).map((row) => row.bookingId);
  if (survivorBookings.length)
    await tx
      .delete(bookingParticipants)
      .where(
        and(
          eq(bookingParticipants.participantId, discarded.id),
          inArray(bookingParticipants.bookingId, survivorBookings),
        ),
      );
  await tx
    .update(bookingParticipants)
    .set({ participantId: survivor.id })
    .where(eq(bookingParticipants.participantId, discarded.id));

  // Firmas: se pasan al que queda, salvo donde la misma firma ya lo cubre (esa fila queda como está).
  const alreadyCovered = (
    await tx
      .select({ signatureId: consentSignatureParticipants.consentSignatureId })
      .from(consentSignatureParticipants)
      .where(eq(consentSignatureParticipants.participantId, survivor.id))
  ).map((row) => row.signatureId);
  const [signaturesResult] = await tx
    .update(consentSignatureParticipants)
    .set({ participantId: survivor.id })
    .where(
      and(
        eq(consentSignatureParticipants.participantId, discarded.id),
        alreadyCovered.length
          ? notInArray(consentSignatureParticipants.consentSignatureId, alreadyCovered)
          : undefined,
      ),
    );

  const now = nowUtc();
  await tx
    .update(participants)
    .set({
      birthDate: survivor.birthDate ?? discarded.birthDate,
      documentType: survivor.documentNumber ? survivor.documentType : discarded.documentType,
      documentNumber: survivor.documentNumber ?? discarded.documentNumber,
      documentNormalized: survivor.documentNumber
        ? survivor.documentNormalized
        : discarded.documentNormalized,
      notes: joinNotes(survivor.notes, discarded.notes),
    })
    .where(eq(participants.id, survivor.id));
  await tx
    .update(participants)
    .set({ mergedIntoId: survivor.id, mergedAt: now, archivedAt: now })
    .where(eq(participants.id, discarded.id));

  const moved = {
    "customer_participants.participant_id": linksMoved,
    "consent_signature_participants.participant_id": (
      signaturesResult as unknown as { affectedRows: number }
    ).affectedRows,
  };
  if (!params.skipAudit)
    await audit(tx, {
      actor: params.actor,
      action: "participants.merged",
      entityType: "participant",
      entityId: survivor.id,
      before: { discardedId: discarded.id },
      after: { survivorId: survivor.id, moved },
    });
  return { survivorId: survivor.id, moved };
}

/** Pares de chicos de una familia que podrían ser la misma persona (mismo nombre y apellido, o mismo nombre y fecha). */
export function possibleDuplicateParticipants<
  T extends {
    participantId: string;
    firstName: string;
    lastName: string;
    birthDate: string | null;
  },
>(family: readonly T[]): [T, T][] {
  const norm = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const pairs: [T, T][] = [];
  for (let i = 0; i < family.length; i++)
    for (let j = i + 1; j < family.length; j++) {
      const a = family[i];
      const b = family[j];
      const sameName = norm(a.firstName) === norm(b.firstName);
      if (
        (sameName && norm(a.lastName) === norm(b.lastName)) ||
        (sameName && a.birthDate !== null && a.birthDate === b.birthDate)
      )
        pairs.push([a, b]);
    }
  return pairs;
}
