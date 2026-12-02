import { and, asc, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { customerParticipants, customers, participants } from "../db/schema";
import { ageOrNull } from "./search";
import type { Relationship } from "./schemas";

export interface FamilyMember {
  participantId: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  age: number | null;
  relationship: Relationship;
  documentType: string | null;
  documentNumber: string | null;
  notes: string | null;
}

/** Los participantes de la familia de un cliente (el adulto que salta primero, después los chicos). */
export async function loadFamily(
  db: DbExecutor,
  customerId: string,
  today: string,
): Promise<FamilyMember[]> {
  const rows = await db
    .select({
      participantId: participants.id,
      firstName: participants.firstName,
      lastName: participants.lastName,
      birthDate: participants.birthDate,
      relationship: customerParticipants.relationship,
      documentType: participants.documentType,
      documentNumber: participants.documentNumber,
      notes: participants.notes,
    })
    .from(customerParticipants)
    .innerJoin(participants, eq(participants.id, customerParticipants.participantId))
    .where(
      and(
        eq(customerParticipants.customerId, customerId),
        isNull(participants.archivedAt),
        isNull(participants.mergedIntoId),
      ),
    )
    .orderBy(asc(participants.birthDate), asc(participants.firstName));
  const members = rows.map((row) => ({
    ...row,
    relationship: row.relationship as Relationship,
    age: ageOrNull(row.birthDate, today),
  }));
  return [
    ...members.filter((m) => m.relationship === "self"),
    ...members.filter((m) => m.relationship !== "self"),
  ];
}

/**
 * Ficha completa para el sistema interno: datos y familia. Si la ficha se fusionó, devuelve a dónde
 * fue (`mergedIntoId`) para redirigir.
 */
export async function getCustomerDetail(db: DbExecutor, id: string, today: string) {
  const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!customer) return null;
  if (customer.mergedIntoId) return { mergedIntoId: customer.mergedIntoId } as const;
  if (customer.archivedAt) return null;
  return { customer, family: await loadFamily(db, id, today) } as const;
}
