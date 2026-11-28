import { and, eq } from "drizzle-orm";
import type { Database, DbExecutor } from "../db/client";
import { getDb } from "../db/client";
import { settings } from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { SETTINGS, isSettingKey, type SettingKey, type SettingValue } from "./registry";

/** El caché vence a los 30 segundos; el proceso que escribe lo borra al instante. */
export const SETTINGS_CACHE_TTL_MS = 30_000;

export class SettingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingError";
  }
}

export interface SettingsServiceOptions {
  now?: () => Date;
  ttlMs?: number;
}

/** Quién guarda: el id de la persona o del usuario; `null` es "el sistema". */
export type SettingActor = string | null;

export function createSettingsService(
  getDatabase: () => Database,
  { now = nowUtc, ttlMs = SETTINGS_CACHE_TTL_MS }: SettingsServiceOptions = {},
) {
  const cache = new Map<string, { value: unknown; expiresAt: number }>();

  function definitionOf(key: string) {
    if (!isSettingKey(key)) throw new SettingError(`La clave de configuración "${key}" no existe.`);
    return SETTINGS[key];
  }

  /** Valor guardado o, si no hay fila, el valor por defecto de la clave. */
  async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    const definition = definitionOf(key);
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now().getTime()) return cached.value as SettingValue<K>;

    const [row] = await getDatabase()
      .select({ value: settings.value })
      .from(settings)
      .where(and(eq(settings.scope, definition.scope), eq(settings.key, definition.name)))
      .limit(1);

    let value: unknown = definition.defaultValue;
    if (row) {
      const parsed = definition.schema.safeParse(row.value);
      if (parsed.success) value = parsed.data;
      else
        console.warn(
          `El valor guardado de "${key}" ya no cumple su esquema: se usa el valor por defecto.`,
        );
    }
    cache.set(key, { value, expiresAt: now().getTime() + ttlMs });
    return value as SettingValue<K>;
  }

  /** Valida contra el esquema y guarda. Un valor inválido no se guarda. */
  async function setSetting<K extends SettingKey>(
    key: K,
    value: SettingValue<K>,
    actor: SettingActor,
    /** Para guardar adentro de una transacción (junto con su auditoría). */
    executor?: DbExecutor,
  ): Promise<void> {
    const definition = definitionOf(key);
    const parsed = definition.schema.safeParse(value);
    if (!parsed.success) {
      throw new SettingError(
        `Valor inválido para "${key}": ${parsed.error.issues.map((i) => i.message).join("; ")}`,
      );
    }
    const at = now();
    await (executor ?? getDatabase())
      .insert(settings)
      .values({
        id: newId(),
        scope: definition.scope,
        key: definition.name,
        value: parsed.data,
        createdAt: at,
        updatedAt: at,
        createdBy: actor,
        updatedBy: actor,
      })
      .onDuplicateKeyUpdate({ set: { value: parsed.data, updatedAt: at, updatedBy: actor } });
    cache.delete(key);
  }

  function clearSettingsCache(): void {
    cache.clear();
  }

  return { getSetting, setSetting, clearSettingsCache };
}

const shared = createSettingsService(getDb);

/** Lee una clave de configuración (con caché de 30 segundos por proceso). */
export const getSetting = shared.getSetting;
/** Guarda una clave de configuración validada. */
export const setSetting = shared.setSetting;
export const clearSettingsCache = shared.clearSettingsCache;
