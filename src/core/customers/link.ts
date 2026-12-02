import { randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import { audit, type AuditActor } from "../audit";
import { nowUtc } from "../dates";
import type { DbExecutor, Transaction } from "../db/client";
import { customerLinkRequests, customers, users } from "../db/schema";
import { sendEmail } from "../email/send";
import { hashPin, verifyPin } from "../staff-auth/pin";
import { mergeCustomers } from "./merge";
import { normalizeDocument, normalizeEmail } from "./normalize";
import { CustomerError } from "./service";

/**
 * Vincular una cuenta web nueva con una ficha que ya existía (plan de la etapa 2, paso C9; `docs/14`,
 * sección 2.2). El documento no es secreto: con escribirlo no alcanza. Se verifica con un código al
 * email de la ficha encontrada o en recepción. **Hasta verificar, la cuenta no ve nada de esa ficha**
 * y la respuesta a la persona es siempre la misma, haya o no una ficha con ese documento.
 */

export const LINK_CODE_MINUTES = 10;
export const LINK_CODE_MAX_ATTEMPTS = 5;
export const LINK_CODES_PER_CUSTOMER_PER_DAY = 3;

/** El mensaje de siempre: no confirma si un documento existe (punto 3 aceptado de la sección 2.3). */
export const LINK_GENERIC_MESSAGE = "El código no es correcto o venció.";

const vigente = () => and(isNull(customers.mergedIntoId), isNull(customers.archivedAt));

/** La única ficha sin cuenta con el mismo email que la cuenta (verificado). Con cero o varias, `null`. */
export async function findClaimableByEmail(db: DbExecutor, email: string) {
  const rows = await db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        eq(customers.emailNormalized, normalizeEmail(email)),
        isNull(customers.userId),
        vigente(),
      ),
    )
    .limit(2);
  return rows.length === 1 ? rows[0] : null;
}

/** El email de la cuenta coincide con el de una ficha: se vincula sola (vuelve a comprobarlo). */
export async function claimByEmail(
  tx: Transaction,
  params: { userId: string; actor: AuditActor },
): Promise<{ customerId: string }> {
  const [account] = await tx
    .select({ email: users.email, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.id, params.userId))
    .limit(1);
  if (!account?.emailVerified)
    throw new CustomerError("not_claimable", "No encontramos datos para vincular.");
  const [already] = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.userId, params.userId), vigente()))
    .limit(1);
  if (already) return { customerId: already.id };
  const found = await findClaimableByEmail(tx, account.email);
  if (!found) throw new CustomerError("not_claimable", "No encontramos datos para vincular.");
  // Se bloquea la ficha: dos cuentas a la vez no se quedan con la misma.
  const [locked] = await tx
    .select({ userId: customers.userId })
    .from(customers)
    .where(eq(customers.id, found.id))
    .for("update");
  if (locked.userId)
    throw new CustomerError("not_claimable", "No encontramos datos para vincular.");
  await tx.update(customers).set({ userId: params.userId }).where(eq(customers.id, found.id));
  const now = nowUtc();
  await tx.insert(customerLinkRequests).values({
    userId: params.userId,
    customerId: found.id,
    method: "email_match",
    status: "verified",
    resolvedAt: now,
  });
  await audit(tx, {
    actor: params.actor,
    action: "customers.account_linked",
    entityType: "customer",
    entityId: found.id,
    after: { method: "email_match", userId: params.userId },
  });
  return { customerId: found.id };
}

/** Un código de 6 dígitos al azar. */
export function generateLinkCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Busca una ficha sin cuenta con el documento dado y arma el pedido: con código al email de esa ficha
 * (si tiene email y hay proveedor) o para confirmar en recepción. Sin ficha, no hace nada. El email se
 * encola en la misma transacción. **No devuelve nada que diga si encontró**: la pantalla es la misma.
 */
export async function startLinkByDocument(
  tx: Transaction,
  params: {
    userId: string;
    requesterCustomerId: string | null;
    documentNumber: string;
    emailEnabled: boolean;
    now?: Date;
  },
): Promise<void> {
  // El código y su hash se calculan SIEMPRE, se use o no: el hash es lo que más tarda, y si solo se
  // calculara cuando el documento existe, el tiempo de respuesta delataría que existe (S-E2-2).
  const code = generateLinkCode();
  const codeHash = await hashPin(code);
  const normalized = normalizeDocument(params.documentNumber);
  if (normalized.length < 4) return;
  const [found] = await tx
    .select({ id: customers.id, email: customers.email })
    .from(customers)
    .where(
      and(
        eq(customers.documentNormalized, normalized),
        isNull(customers.userId),
        vigente(),
        params.requesterCustomerId ? ne(customers.id, params.requesterCustomerId) : undefined,
      ),
    )
    .limit(1);
  if (!found) return;
  const now = params.now ?? nowUtc();

  // Lo pendiente de esta cuenta para esa ficha se da por vencido: vale el pedido nuevo.
  await tx
    .update(customerLinkRequests)
    .set({ status: "expired", resolvedAt: now })
    .where(
      and(
        eq(customerLinkRequests.userId, params.userId),
        eq(customerLinkRequests.customerId, found.id),
        eq(customerLinkRequests.status, "pending"),
      ),
    );

  const recentCodes = await tx
    .select({ id: customerLinkRequests.id })
    .from(customerLinkRequests)
    .where(
      and(
        eq(customerLinkRequests.customerId, found.id),
        eq(customerLinkRequests.method, "email_code"),
        gt(customerLinkRequests.createdAt, new Date(now.getTime() - 24 * 3_600_000)),
      ),
    );
  const canSendCode =
    Boolean(found.email) &&
    params.emailEnabled &&
    recentCodes.length < LINK_CODES_PER_CUSTOMER_PER_DAY;

  if (canSendCode) {
    await tx.insert(customerLinkRequests).values({
      userId: params.userId,
      customerId: found.id,
      requesterCustomerId: params.requesterCustomerId,
      method: "email_code",
      status: "pending",
      codeHash,
      codeExpiresAt: new Date(now.getTime() + LINK_CODE_MINUTES * 60_000),
    });
    await sendEmail(
      tx,
      "link-code",
      found.email!,
      { code, expiresMinutes: LINK_CODE_MINUTES },
      { type: "customer", id: found.id },
    );
    return;
  }
  await tx.insert(customerLinkRequests).values({
    userId: params.userId,
    customerId: found.id,
    requesterCustomerId: params.requesterCustomerId,
    method: "reception",
    status: "pending",
  });
}

/** Termina un vínculo verificado: la ficha nueva de la cuenta se une a la que ya existía (que queda). */
async function completeLink(
  tx: Transaction,
  request: typeof customerLinkRequests.$inferSelect,
  actor: AuditActor,
  resolvedBy: string | null,
) {
  const [existing] = await tx
    .select({ userId: customers.userId, mergedIntoId: customers.mergedIntoId })
    .from(customers)
    .where(eq(customers.id, request.customerId))
    .for("update");
  if (!existing || existing.mergedIntoId)
    throw new CustomerError("link_stale", "Esa ficha ya no existe.");
  if (existing.userId)
    throw new CustomerError(
      "link_stale",
      "Esa ficha ya tiene una cuenta web vinculada: no se puede vincular otra.",
    );
  await tx
    .update(customerLinkRequests)
    .set({ status: "verified", resolvedAt: nowUtc(), resolvedBy, codeHash: null })
    .where(eq(customerLinkRequests.id, request.id));
  const [requester] = request.requesterCustomerId
    ? await tx
        .select({ id: customers.id, mergedIntoId: customers.mergedIntoId })
        .from(customers)
        .where(eq(customers.id, request.requesterCustomerId))
    : [];
  if (requester && !requester.mergedIntoId)
    await mergeCustomers(tx, {
      survivorId: request.customerId,
      discardedId: requester.id,
      actor,
      reason: `Vínculo de cuenta web (${request.method === "reception" ? "en recepción" : "con código"})`,
    });
  else
    await tx
      .update(customers)
      .set({ userId: request.userId })
      .where(eq(customers.id, request.customerId));
  await audit(tx, {
    actor,
    action: "customers.account_linked",
    entityType: "customer",
    entityId: request.customerId,
    after: { method: request.method, userId: request.userId },
  });
  return { customerId: request.customerId };
}

export type LinkCodeOutcome = { kind: "linked"; customerId: string } | { kind: "wrong" };

/**
 * Verifica el código que llegó al email de la ficha. Con el correcto, vincula (y une las fichas). Con
 * cinco errores, el pedido vence. La respuesta ante cualquier error es siempre la misma.
 */
export async function verifyLinkCode(
  tx: Transaction,
  params: { userId: string; code: string; actor: AuditActor; now?: Date },
): Promise<LinkCodeOutcome> {
  const now = params.now ?? nowUtc();
  const [request] = await tx
    .select()
    .from(customerLinkRequests)
    .where(
      and(
        eq(customerLinkRequests.userId, params.userId),
        eq(customerLinkRequests.method, "email_code"),
        eq(customerLinkRequests.status, "pending"),
      ),
    )
    .orderBy(desc(customerLinkRequests.createdAt))
    .limit(1)
    .for("update");
  if (!request || !request.codeExpiresAt || request.codeExpiresAt.getTime() <= now.getTime())
    return { kind: "wrong" };
  if (!(await verifyPin(params.code, request.codeHash))) {
    const attempts = request.attempts + 1;
    await tx
      .update(customerLinkRequests)
      .set({
        attempts,
        ...(attempts >= LINK_CODE_MAX_ATTEMPTS ? { status: "expired", resolvedAt: now } : {}),
      })
      .where(eq(customerLinkRequests.id, request.id));
    return { kind: "wrong" };
  }
  const { customerId } = await completeLink(tx, request, params.actor, null);
  return { kind: "linked", customerId };
}

/** Recepción aprueba un pedido pendiente (la persona mostró su documento). */
export async function approveLinkRequest(
  tx: Transaction,
  params: { requestId: string; actor: AuditActor; approvedBy: string },
) {
  const [request] = await tx
    .select()
    .from(customerLinkRequests)
    .where(eq(customerLinkRequests.id, params.requestId))
    .for("update");
  if (!request || request.status !== "pending")
    throw new CustomerError("link_not_pending", "Ese pedido ya no está pendiente.");
  return completeLink(tx, request, params.actor, params.approvedBy);
}

export async function rejectLinkRequest(
  tx: Transaction,
  params: { requestId: string; actor: AuditActor; rejectedBy: string },
) {
  const [request] = await tx
    .select()
    .from(customerLinkRequests)
    .where(eq(customerLinkRequests.id, params.requestId))
    .for("update");
  if (!request || request.status !== "pending")
    throw new CustomerError("link_not_pending", "Ese pedido ya no está pendiente.");
  await tx
    .update(customerLinkRequests)
    .set({
      status: "rejected",
      resolvedAt: nowUtc(),
      resolvedBy: params.rejectedBy,
      codeHash: null,
    })
    .where(eq(customerLinkRequests.id, request.id));
  await audit(tx, {
    actor: params.actor,
    action: "customers.link_rejected",
    entityType: "customer",
    entityId: request.customerId,
    after: { userId: request.userId },
  });
}

/** Pedidos pendientes hacia una ficha, con el email de la cuenta que lo pidió (para recepción). */
export async function pendingLinkRequestsFor(db: DbExecutor, customerId: string) {
  return db
    .select({
      id: customerLinkRequests.id,
      method: customerLinkRequests.method,
      createdAt: customerLinkRequests.createdAt,
      accountEmail: users.email,
    })
    .from(customerLinkRequests)
    .innerJoin(users, eq(users.id, customerLinkRequests.userId))
    .where(
      and(
        eq(customerLinkRequests.customerId, customerId),
        eq(customerLinkRequests.status, "pending"),
      ),
    )
    .orderBy(desc(customerLinkRequests.createdAt));
}
