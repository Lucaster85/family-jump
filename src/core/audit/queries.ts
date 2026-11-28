import { and, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import type { Database } from "../db/client";
import { auditLog } from "../db/schema";

export const AUDIT_PAGE_SIZE = 20;

export interface AuditFilters {
  /** Id de la persona (del personal o usuario) que actuó. */
  actorId?: string;
  action?: string;
  /** Inclusive. */
  from?: Date;
  /** Exclusive. */
  to?: Date;
  page?: number;
}

function conditions(filters: AuditFilters): SQL | undefined {
  const parts: SQL[] = [];
  if (filters.actorId) {
    parts.push(
      sql`(${auditLog.actorStaffMemberId} = ${filters.actorId} OR ${auditLog.actorUserId} = ${filters.actorId})`,
    );
  }
  if (filters.action) parts.push(eq(auditLog.action, filters.action));
  if (filters.from) parts.push(gte(auditLog.createdAt, filters.from));
  if (filters.to) parts.push(lt(auditLog.createdAt, filters.to));
  return parts.length ? and(...parts) : undefined;
}

/** Lista por fecha (la más reciente primero), con filtros por persona y por acción, paginada. */
export async function listAuditLog(db: Database, filters: AuditFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const where = conditions(filters);
  const [{ total }] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(auditLog)
    .where(where);
  const rows = await db
    .select()
    .from(auditLog)
    .where(where)
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(AUDIT_PAGE_SIZE)
    .offset((page - 1) * AUDIT_PAGE_SIZE);
  const count = Number(total);
  return { rows, page, pageCount: Math.max(1, Math.ceil(count / AUDIT_PAGE_SIZE)), total: count };
}

/** Detalle de una entrada, con el antes y el después. */
export async function getAuditEntry(db: Database, id: string) {
  const [row] = await db.select().from(auditLog).where(eq(auditLog.id, id)).limit(1);
  return row ?? null;
}

/** Acciones que figuran en el registro (para el filtro). */
export async function listAuditActions(db: Database): Promise<string[]> {
  const rows = await db
    .selectDistinct({ action: auditLog.action })
    .from(auditLog)
    .orderBy(auditLog.action);
  return rows.map((row) => row.action);
}
