import type { z } from "zod";
import {
  authorize,
  AuthorizationError,
  type AuthorizedActor,
  type StaffSession,
} from "@/core/auth/authorize";
import type { PermissionKey } from "@/core/auth/permissions";
import type { ModuleKey } from "@/core/modules/modules";
import { runAs } from "@/core/db/actor";
import type { Database, DbExecutor } from "@/core/db/client";
import { withTransaction } from "@/core/db/transaction";
import { runOnce } from "@/core/idempotency";
import { rateLimit, rateLimitKey, type RateLimitRule } from "@/core/rate-limit";
import { consumeApproval, registerApprovableAction } from "@/core/staff-auth";
import { invalidateWebContent } from "@/core/web/content-cache";
import { ActionError, MESSAGES, type ActionResult } from "./errors";
import { getActionRuntime } from "./runtime";

/** Quién puede ejecutar la acción (docs/etapas/etapa-0-base.md, 5.3). */
export type ActionAccess<I> =
  | {
      kind: "staff";
      /**
       * El permiso que exige la acción. Puede resolverse según la entrada (por ejemplo, cada
       * importador declara el suyo): en ese caso se autoriza después de validar la entrada.
       */
      permission:
        | PermissionKey
        | ((input: I, deps: { db: Database }) => PermissionKey | Promise<PermissionKey>);
      /** Si la acción es de una sede, de dónde sale su identificador. */
      locationId?: (input: I) => string | undefined;
    }
  | { kind: "customer" }
  /** Cualquier persona del personal con sesión (sin permiso): su perfil, cambiar su clave, cerrar sesión. */
  | { kind: "session"; /** También con sesión de PIN. */ allowPin?: boolean }
  | { kind: "public" };

export interface ActionContext {
  /** La conexión o, en una acción transaccional, la transacción abierta. */
  db: DbExecutor;
  /** Quién actúa; `null` en una acción pública. */
  actorId: string | null;
  /** Si es del personal, lo que se autorizó (incluye el tope del permiso). */
  staff: AuthorizedActor | null;
  /** La sesión del personal que hizo el pedido (con PIN: la del operador activo), si la hay. */
  session: StaffSession | null;
  /** Si la acción se aprobó con un PIN en el momento: quién operaba y quién aprobó. */
  approval: {
    approverStaffMemberId: string;
    operatorStaffMemberId: string | null;
    kind: "confirm" | "authorize";
  } | null;
  clientIp: string;
}

export interface ActionConfig<S extends z.ZodType, R> {
  /** Nombre único de la acción (se usa en el límite de pedidos y en las claves de idempotencia). */
  name: string;
  access: ActionAccess<z.infer<S>>;
  input: S;
  /**
   * Módulo que tiene que estar prendido, además del del permiso (por ejemplo, instituciones viven en
   * "Grupos y contingentes" aunque las edite quien edita clientes). Apagado, la acción no existe.
   */
  module?: ModuleKey;
  /** Todo lo que escribe va en una sola transacción (D16). */
  transactional?: boolean;
  /** El formulario manda una clave: enviarlo dos veces ejecuta una sola vez. Exige `transactional`. */
  idempotent?: boolean;
  /** Límite de pedidos por IP (y por persona si hay sesión). Obligatorio en las acciones públicas. */
  rateLimit?: RateLimitRule;
  /**
   * "PIN en el momento" (`always`: siempre pide el PIN, aunque haya un operador activo; queda a nombre de
   * quien lo ingresó) o "autorización en el momento" (`if-lacking`: si quien opera no tiene el permiso,
   * otra persona que lo tiene ingresa su PIN). Solo para acciones del personal.
   */
  approval?: { mode: "always" | "if-lacking"; permission: PermissionKey };
  /**
   * Autorización por **tope** (etapa 4, RS7: descuentos). Quien opera tiene que tener el permiso de la
   * acción; si lo que pide (`requiredValue`, por ejemplo el porcentaje de un descuento) supera su tope en
   * `permission` (el mayor entre su rol y sus extras), hace falta el PIN de alguien cuyo tope alcance.
   * La auditoría guarda a los dos.
   */
  valueApproval?: {
    permission: PermissionKey;
    requiredValue: (input: z.infer<S>, deps: { db: DbExecutor }) => Promise<number>;
  };
  /**
   * La acción cambia algo que ve el público de la web (una página, un banner, el menú, los datos del
   * negocio…): al terminar bien, se vacía la caché de contenido para que se vea en el pedido siguiente.
   */
  invalidatesWebContent?: boolean;
  handler: (input: z.infer<S>, context: ActionContext) => Promise<R>;
}

export interface ActionOptions {
  /** Clave generada al abrir el formulario (acciones idempotentes). */
  idempotencyKey?: string;
  /** Aprobación de un solo uso emitida por el servidor (acciones con PIN en el momento). */
  approvalToken?: string;
}

const MAX_KEY_LENGTH = 64;

/**
 * ÚNICA forma de crear una acción del servidor (lo verifica una prueba estructural). Se encarga de:
 * límite de pedidos → sesión → `authorize` → validar la entrada → establecer quién actúa (para
 * `created_by`/`updated_by`) → transacción e idempotencia → y convertir cualquier error en un
 * resultado sin datos internos.
 */
export function defineAction<S extends z.ZodType, R>(config: ActionConfig<S, R>) {
  if (config.idempotent && !config.transactional) {
    throw new Error(`La acción "${config.name}" es idempotente: tiene que ser transaccional.`);
  }
  if (config.access.kind === "public" && !config.rateLimit) {
    throw new Error(`La acción pública "${config.name}" tiene que declarar su límite de pedidos.`);
  }

  if (config.approval) {
    if (config.access.kind !== "staff")
      throw new Error(`La acción "${config.name}": el PIN en el momento es solo para el personal.`);
    registerApprovableAction(config.name, config.approval);
  }
  if (config.valueApproval) {
    if (config.access.kind !== "staff" || config.approval)
      throw new Error(
        `La acción "${config.name}": la autorización por tope es solo para el personal.`,
      );
    registerApprovableAction(config.name, {
      permission: config.valueApproval.permission,
      mode: "if-lacking",
    });
  }

  return async function action(
    rawInput: z.input<S>,
    options: ActionOptions = {},
  ): Promise<ActionResult<R>> {
    const runtime = getActionRuntime();
    try {
      const db = runtime.getDb();
      const clientIp = await runtime.getClientIp();

      // 1. Límite de pedidos (por IP). Un pedido rechazado igual cuenta.
      if (config.rateLimit) {
        const result = await rateLimit(
          db,
          rateLimitKey("action", config.name, "ip", clientIp),
          config.rateLimit,
        );
        if (!result.allowed) return fail("rate_limited", MESSAGES.rateLimited);
      }

      // 2. Sesión y permiso: sin esto no se ejecuta nada.
      let actorId: string | null = null;
      let staff: AuthorizedActor | null = null;
      let session: StaffSession | null = null;
      let approval: ActionContext["approval"] = null;
      let needsApproval = false;
      let staffContext: ReturnType<typeof runtime.getAuthContext> | null = null;
      if (config.access.kind === "staff") {
        staffContext = runtime.getAuthContext(await runtime.getStaffSession());
        session = staffContext.session;
        if (typeof config.access.permission === "function") {
          // Permiso según la entrada: sin sesión no se sigue; el permiso se exige tras validar la entrada.
          if (!session) throw new AuthorizationError("no_session");
        } else if (config.approval?.mode === "always") {
          // PIN en el momento: siempre lo pide aunque haya un operador activo. Hace falta la sesión del puesto.
          if (!session) throw new AuthorizationError("no_session");
          needsApproval = true;
        } else {
          try {
            staff = await authorize(staffContext, config.access.permission);
            actorId = staff.actorId;
          } catch (error) {
            // Autorización en el momento: si a quien opera le falta el permiso, otra persona lo aprueba con su PIN.
            if (
              config.approval &&
              error instanceof AuthorizationError &&
              error.code === "forbidden"
            )
              needsApproval = true;
            else throw error;
          }
        }
      } else if (config.access.kind === "session") {
        session = await runtime.getStaffSession();
        if (!session || (session.method === "pin" && !config.access.allowPin))
          throw new AuthorizationError("no_session");
        actorId = session.staffMemberId ?? session.userId;
      } else if (config.access.kind === "customer") {
        const customer = await runtime.getCustomerSession();
        if (!customer) return fail("unauthorized", MESSAGES.unauthorized);
        actorId = customer.userId;
      }

      // 2b. Módulo propio de la acción: apagado, es como si no existiera.
      if (config.module && !(await runtime.getAuthContext(null).isModuleEnabled(config.module)))
        return fail("unauthorized", MESSAGES.unauthorized);

      // 3. Validación de la entrada: lo inválido no llega a la función.
      const parsed = config.input.safeParse(rawInput);
      if (!parsed.success) {
        return {
          ok: false,
          code: "invalid_input",
          message: MESSAGES.invalidInput,
          fieldErrors: fieldErrorsOf(parsed.error),
        };
      }
      const input = parsed.data as z.infer<S>;

      // 4. Permiso dinámico y/o sede: se autoriza con lo que ahora se sabe de la entrada.
      if (config.access.kind === "staff" && staffContext && !needsApproval) {
        const dynamic = typeof config.access.permission === "function";
        const permission =
          typeof config.access.permission === "function"
            ? await config.access.permission(input, { db })
            : config.access.permission;
        const locationId = config.access.locationId?.(input);
        if (dynamic || locationId) {
          staff = await authorize(staffContext, permission, locationId ? { locationId } : {});
          actorId = staff.actorId;
        }
      }

      // 4a. Autorización por tope: si lo que pide supera el tope de quien opera, hace falta el PIN de
      // alguien cuyo tope alcance (la aprobación queda atada a ESTOS datos).
      let requiredValue = 0;
      if (config.valueApproval && staffContext && staff) {
        requiredValue = await config.valueApproval.requiredValue(input, { db });
        if (requiredValue > 0) {
          const own = await authorize(staffContext, config.valueApproval.permission).then(
            (actor) => actor.limit ?? 0,
            () => 0,
          );
          if (own + 1e-9 < requiredValue) {
            if (!session) throw new AuthorizationError("no_session");
            const consumed = await consumeApproval(db, runtime.getStaffSecret?.() ?? "", {
              token: options.approvalToken,
              action: config.name,
              payload: input,
              deviceId: session.deviceId ?? null,
            });
            if (consumed.kind !== "ok") return fail("approval_required", MESSAGES.approvalRequired);
            const approverSession: StaffSession = {
              staffMemberId: consumed.approverStaffMemberId,
              userId: null,
              isSuperadmin: false,
              method: "pin",
              locationIds: session.locationIds,
              deviceId: session.deviceId ?? null,
            };
            const approver = await authorize(
              runtime.getAuthContext(approverSession),
              config.valueApproval.permission,
            ).catch(() => null);
            if (!approver || (approver.limit ?? 0) + 1e-9 < requiredValue)
              return fail(
                "approval_insufficient",
                "La persona que autorizó no tiene un tope suficiente para esto.",
              );
            approval = {
              approverStaffMemberId: consumed.approverStaffMemberId,
              operatorStaffMemberId: consumed.operatorStaffMemberId,
              kind: consumed.approvalKind,
            };
          }
        }
      }

      // 4b. PIN en el momento / autorización en el momento: se consume la aprobación de un solo uso
      // (atada a ESTA acción, a ESTOS datos y a ESTE puesto). Quien ingresó el PIN queda como autor.
      if (needsApproval && config.approval && session) {
        const consumed = await consumeApproval(db, runtime.getStaffSecret?.() ?? "", {
          token: options.approvalToken,
          action: config.name,
          payload: input,
          deviceId: session.deviceId ?? null,
        });
        if (consumed.kind !== "ok") return fail("approval_required", MESSAGES.approvalRequired);
        const approverSession: StaffSession = {
          staffMemberId: consumed.approverStaffMemberId,
          userId: null,
          isSuperadmin: false,
          method: "pin",
          locationIds: session.locationIds,
          deviceId: session.deviceId ?? null,
        };
        staff = await authorize(
          runtime.getAuthContext(approverSession),
          config.approval.permission,
        );
        actorId = staff.actorId;
        approval = {
          approverStaffMemberId: consumed.approverStaffMemberId,
          operatorStaffMemberId: consumed.operatorStaffMemberId,
          kind: consumed.approvalKind,
        };
      }

      // 5. Se ejecuta con el actor establecido: la capa de datos completa created_by y updated_by.
      const context = (executor: DbExecutor): ActionContext => ({
        db: executor,
        actorId,
        staff,
        session,
        approval,
        clientIp,
      });
      const result = await runAs(actorId, async () => {
        if (!config.transactional) {
          return ok(await config.handler(input, context(db)));
        }
        if (!config.idempotent) {
          return ok(await withTransaction((tx) => config.handler(input, context(tx)), { db }));
        }

        const key = options.idempotencyKey;
        if (!key || key.length > MAX_KEY_LENGTH)
          return fail("idempotency_key_missing", MESSAGES.idempotencyKeyMissing);
        return await withTransaction(
          async (tx): Promise<ActionResult<R>> => {
            const outcome = await runOnce(
              tx,
              { key, action: config.name, actor: actorId },
              async () => ok(await config.handler(input, context(tx))),
            );
            if ("conflict" in outcome)
              return fail("idempotency_conflict", MESSAGES.idempotencyConflict);
            return outcome.value as ActionResult<R>;
          },
          { db },
        );
      });
      if (result.ok && config.invalidatesWebContent) invalidateWebContent();
      return result;
    } catch (error) {
      if (error instanceof AuthorizationError) return fail("unauthorized", MESSAGES.unauthorized);
      if (error instanceof ActionError) return fail(error.code, error.message);
      // Error inesperado: se registra en el servidor y a la persona se le muestra un mensaje genérico.
      console.error(`Error en la acción "${config.name}":`, error);
      return fail("internal", MESSAGES.internal);
    }
  };
}

function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

function fail(code: string, message: string): ActionResult<never> {
  return { ok: false, code, message };
}

function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "_";
    (errors[path] ??= []).push(issue.message);
  }
  return errors;
}
