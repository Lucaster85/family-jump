import { and, asc, desc, eq, isNull, like, or, sql, type SQL } from "drizzle-orm";
import type { AnyMySqlColumn } from "drizzle-orm/mysql-core";
import { ageOn } from "../dates";
import type { DbExecutor } from "../db/client";
import { customerLinkRequests, customerParticipants, customers, participants } from "../db/schema";
import { classifySearch, normalizeDocument, normalizeEmail, normalizePhone } from "./normalize";

/**
 * Búsqueda de clientes del sistema interno (plan de la etapa 2, sección 4.1). Nunca devuelve las
 * notas (pueden tener datos de salud, K18) ni fichas fusionadas o archivadas. Nunca se usa en la
 * web pública ni en un lookup.
 */

export const SEARCH_LIMIT = 20;

export interface CustomerSearchRow {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string | null;
  phone: string | null;
  email: string | null;
  hasAccount: boolean;
  participantCount: number;
}

const vigente = () => and(isNull(customers.mergedIntoId), isNull(customers.archivedAt));

/** Comienzo de una palabra: al principio o después de un espacio ("José" en "María José"). */
function startsWord(column: AnyMySqlColumn, word: string) {
  return or(like(column, `${word}%`), like(column, `% ${word}%`));
}

function nameCondition(words: string[]): SQL | undefined {
  return and(
    ...words.map((word) =>
      or(
        startsWord(customers.firstName, word),
        startsWord(customers.lastName, word),
        sql`exists (select 1 from ${customerParticipants} cp inner join ${participants} p on p.id = cp.participant_id where cp.customer_id = ${customers.id} and p.archived_at is null and (p.first_name like ${`${word}%`} or p.first_name like ${`% ${word}%`} or p.last_name like ${`${word}%`} or p.last_name like ${`% ${word}%`}))`,
      ),
    ),
  );
}

/** Busca por email, documento, teléfono o nombre (el camino lo decide lo escrito). Sin texto, los últimos modificados. */
export async function searchCustomers(
  db: DbExecutor,
  query: string,
  limit = SEARCH_LIMIT,
  options: { pendingLink?: boolean } = {},
): Promise<CustomerSearchRow[]> {
  const search = classifySearch(query);
  let condition: SQL | undefined;
  let exactDocument: string | null = null;
  if (search.kind === "email") {
    condition = eq(customers.emailNormalized, search.email);
  } else if (search.kind === "number") {
    exactDocument = normalizeDocument(search.digits);
    const phone = normalizePhone(search.raw).value;
    condition = or(
      eq(customers.documentNormalized, exactDocument),
      phone ? eq(customers.phoneNormalized, phone) : undefined,
      search.digits.length >= 8 ? like(customers.phoneNormalized, `%${search.digits}`) : undefined,
    );
  } else if (search.kind === "name") {
    condition = nameCondition(search.words);
  }

  const rows = await db
    .select({
      id: customers.id,
      firstName: customers.firstName,
      lastName: customers.lastName,
      documentNumber: customers.documentNumber,
      phone: customers.phone,
      email: customers.email,
      userId: customers.userId,
      participantCount: sql<number>`(select count(*) from ${customerParticipants} cp inner join ${participants} p on p.id = cp.participant_id where cp.customer_id = customers.id and cp.relationship <> 'self' and p.archived_at is null)`,
    })
    .from(customers)
    .where(
      and(
        vigente(),
        condition,
        options.pendingLink
          ? sql`exists (select 1 from ${customerLinkRequests} lr where lr.customer_id = customers.id and lr.status = 'pending')`
          : undefined,
      ),
    )
    .orderBy(
      ...(exactDocument
        ? [sql`case when ${customers.documentNormalized} = ${exactDocument} then 0 else 1 end`]
        : []),
      desc(customers.updatedAt),
    )
    .limit(Math.min(Math.max(limit, 1), 50));

  return rows.map(({ userId, participantCount, ...row }) => ({
    ...row,
    hasAccount: userId !== null,
    participantCount: Number(participantCount),
  }));
}

export interface PossibleDuplicate {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string | null;
  phone: string | null;
}

/**
 * Fichas que podrían ser la misma persona (mismo documento, email o teléfono normalizado), para el
 * aviso "¿Es esta persona?" del alta. No impide guardar (K4).
 */
export async function findPossibleDuplicates(
  db: DbExecutor,
  input: { documentNumber?: string; email?: string; phone?: string; excludeId?: string },
): Promise<PossibleDuplicate[]> {
  const conditions: SQL[] = [];
  const document = input.documentNumber ? normalizeDocument(input.documentNumber) : "";
  if (document.length >= 4) conditions.push(eq(customers.documentNormalized, document));
  if (input.email?.includes("@"))
    conditions.push(eq(customers.emailNormalized, normalizeEmail(input.email)));
  const phone = input.phone ? normalizePhone(input.phone) : null;
  if (phone?.valid) conditions.push(eq(customers.phoneNormalized, phone.value));
  if (conditions.length === 0) return [];
  return db
    .select({
      id: customers.id,
      firstName: customers.firstName,
      lastName: customers.lastName,
      documentNumber: customers.documentNumber,
      phone: customers.phone,
    })
    .from(customers)
    .where(
      and(
        vigente(),
        or(...conditions),
        input.excludeId ? sql`${customers.id} <> ${input.excludeId}` : undefined,
      ),
    )
    .orderBy(desc(customers.updatedAt))
    .limit(5);
}

export interface ParticipantSearchRow {
  id: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  /** Nombre de un responsable, para reconocerlo. */
  responsible: string | null;
}

/** Participantes por nombre (para sumar a un chico que ya está en otra familia). */
export async function searchParticipants(
  db: DbExecutor,
  query: string,
  limit = SEARCH_LIMIT,
): Promise<ParticipantSearchRow[]> {
  const search = classifySearch(query);
  if (search.kind !== "name") return [];
  const rows = await db
    .select({
      id: participants.id,
      firstName: participants.firstName,
      lastName: participants.lastName,
      birthDate: participants.birthDate,
      responsible: sql<
        string | null
      >`(select concat(c.first_name, ' ', c.last_name) from ${customerParticipants} cp inner join ${customers} c on c.id = cp.customer_id where cp.participant_id = participants.id and c.merged_into_id is null order by cp.created_at limit 1)`,
    })
    .from(participants)
    .where(
      and(
        isNull(participants.archivedAt),
        isNull(participants.mergedIntoId),
        ...search.words.map((word) =>
          or(startsWord(participants.firstName, word), startsWord(participants.lastName, word)),
        ),
      ),
    )
    .orderBy(asc(participants.lastName), asc(participants.firstName))
    .limit(Math.min(Math.max(limit, 1), 50));
  return rows;
}

/** Edad a la fecha dada, o `null` si no tiene fecha de nacimiento. */
export function ageOrNull(birthDate: string | null, today: string): number | null {
  return birthDate ? ageOn(birthDate, today) : null;
}
