import type { Database } from "../db/client";
import type { StaffSession } from "../auth/authorize";
import type { ModuleKey } from "../modules/modules";

/**
 * Campos que un lookup puede devolver. Nunca datos de clientes, de menores ni de dinero:
 * solo lo necesario para llenar un selector.
 */
export const ALLOWED_LOOKUP_FIELDS = ["id", "name", "code", "order", "level", "active"] as const;
export type LookupField = (typeof ALLOWED_LOOKUP_FIELDS)[number];

export interface LookupQueryParams {
  db: Database;
  session: StaffSession;
  /** Texto de búsqueda (ya recortado), si lo hay. */
  q?: string;
  limit: number;
  /** Para los lookups que filtran según los módulos prendidos (por ejemplo, los tipos de producto). */
  isModuleEnabled: (module: ModuleKey) => Promise<boolean>;
}

export interface LookupDefinition {
  /** Clave de la dirección: `/api/lookups/<clave>`. */
  key: string;
  /** Si su módulo está apagado, devuelve vacío. */
  module?: ModuleKey;
  fields: readonly LookupField[];
  query: (params: LookupQueryParams) => Promise<Record<string, unknown>[]>;
}

export class LookupDefinitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LookupDefinitionError";
  }
}

const registry = new Map<string, LookupDefinition>();

/** Define un lookup. Falla si pide un campo fuera de la lista permitida. */
export function defineLookup(definition: LookupDefinition): LookupDefinition {
  if (!/^[a-z][a-z0-9-]*$/.test(definition.key)) {
    throw new LookupDefinitionError(`Clave de lookup inválida: "${definition.key}"`);
  }
  if (!definition.fields.includes("id") || !definition.fields.includes("name")) {
    throw new LookupDefinitionError(
      `El lookup "${definition.key}" tiene que devolver al menos id y name`,
    );
  }
  for (const field of definition.fields) {
    if (!(ALLOWED_LOOKUP_FIELDS as readonly string[]).includes(field)) {
      throw new LookupDefinitionError(
        `El lookup "${definition.key}" no puede devolver el campo "${field}"`,
      );
    }
  }
  registry.set(definition.key, definition);
  return definition;
}

export function getLookup(key: string): LookupDefinition | undefined {
  return registry.get(key);
}

export function allLookups(): LookupDefinition[] {
  return [...registry.values()];
}

/** Solo para las pruebas. */
export function clearLookups(): void {
  registry.clear();
}

export type LookupResult =
  | { status: "ok"; items: Record<string, unknown>[] }
  | { status: "unauthorized" }
  | { status: "not_found" };

export const DEFAULT_LOOKUP_LIMIT = 20;
export const MAX_LOOKUP_LIMIT = 50;
export const MAX_LOOKUP_QUERY_LENGTH = 100;

/**
 * Ejecuta un lookup. Exige SESIÓN del personal (no permiso) y devuelve solo los campos declarados,
 * aunque la consulta traiga más.
 */
export async function runLookup(
  key: string,
  params: {
    db: Database;
    session: StaffSession | null;
    q?: string;
    limit?: number;
    isModuleEnabled: (module: ModuleKey) => Promise<boolean>;
  },
): Promise<LookupResult> {
  if (!params.session) return { status: "unauthorized" };
  const definition = getLookup(key);
  if (!definition) return { status: "not_found" };

  if (definition.module && !(await params.isModuleEnabled(definition.module))) {
    return { status: "ok", items: [] };
  }

  const limit = Math.min(
    Math.max(Math.trunc(params.limit ?? DEFAULT_LOOKUP_LIMIT) || DEFAULT_LOOKUP_LIMIT, 1),
    MAX_LOOKUP_LIMIT,
  );
  const q = params.q?.trim().slice(0, MAX_LOOKUP_QUERY_LENGTH) || undefined;
  const rows = await definition.query({
    db: params.db,
    session: params.session,
    q,
    limit,
    isModuleEnabled: params.isModuleEnabled,
  });

  const items = rows.slice(0, limit).map((row) => {
    const picked: Record<string, unknown> = {};
    for (const field of definition.fields) picked[field] = row[field];
    return picked;
  });
  return { status: "ok", items };
}
