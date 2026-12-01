import { z } from "zod";
import { isId, newId } from "../ids";
import { isSafeLink } from "./links";
import { unsafeLinks } from "./richtext";

/**
 * Bloques de las páginas de la web (`docs/08`, sección 3; `docs/09`, sección 10). Cada tipo tiene su
 * esquema validado en el código: el cliente edita todo, pero **dentro de un diseño que no se rompe**
 * (límites de caracteres, un solo medio por lugar, links seguros).
 *
 * Cada tipo declara dos esquemas:
 * - `draft`: lo mínimo para guardar un borrador a medio hacer (límites y links seguros).
 * - `publish`: lo que hace falta para mostrarse en la web (los campos obligatorios).
 *
 * Cada bloque guarda la **versión de su esquema** (`schemaVersion`): cuando un tipo cambia, `migrations`
 * lleva los bloques viejos del historial a la forma actual, así las versiones anteriores se siguen
 * pudiendo abrir y restaurar.
 */

export const MAX_BLOCKS_PER_PAGE = 50;

const link = z
  .string()
  .trim()
  .max(300, "El link tiene como máximo 300 caracteres")
  .refine(
    isSafeLink,
    "El link tiene que empezar con https:// o ser una dirección del sitio (como /cumples)",
  );
const mediaRef = z.string().refine(isId, "El medio elegido no es válido");

const heroDraft = z.object({
  mediaId: mediaRef.nullable(),
  title: z.string().trim().max(80, "El título tiene como máximo 80 caracteres"),
  subtitle: z.string().trim().max(160, "El subtítulo tiene como máximo 160 caracteres"),
  buttonText: z.string().trim().max(30, "El texto del botón tiene como máximo 30 caracteres"),
  buttonTarget: link,
});

const textDraft = z.object({
  heading: z.string().trim().max(80, "El título tiene como máximo 80 caracteres"),
  body: z
    .string()
    .trim()
    .max(4000, "El texto tiene como máximo 4000 caracteres")
    .refine((value) => unsafeLinks(value).length === 0, "Hay un link que no es válido"),
});

const imageDraft = z.object({
  mediaId: mediaRef.nullable(),
  caption: z.string().trim().max(150, "El pie de foto tiene como máximo 150 caracteres"),
  linkTarget: link,
});

export interface BlockTypeDefinition {
  label: string;
  description: string;
  /** Versión actual del esquema de este tipo. */
  version: number;
  draft: z.ZodType<Record<string, unknown>>;
  publish: z.ZodType<Record<string, unknown>>;
  defaults: () => Record<string, unknown>;
  /** De la versión `n` a la `n + 1`. Vacío mientras el tipo no haya cambiado. */
  migrations: Record<number, (data: Record<string, unknown>) => Record<string, unknown>>;
  /** Frase corta para la lista del editor. */
  summarize: (data: Record<string, unknown>) => string;
  /** Medios que usa el bloque (para resolverlos y para saber si un medio está en uso). */
  mediaIds: (data: Record<string, unknown>) => string[];
}

const str = (value: unknown) => (typeof value === "string" ? value : "");

export const BLOCK_TYPES = {
  hero: {
    label: "Portada",
    description: "Imagen o video grande con un título y, si querés, un botón.",
    version: 1,
    draft: heroDraft,
    publish: heroDraft
      .refine((value) => value.title.length > 0, {
        message: "Falta el título de la portada",
        path: ["title"],
      })
      .refine((value) => value.buttonText.length > 0 === value.buttonTarget.length > 0, {
        message: "El botón necesita el texto y el link juntos (o ninguno de los dos)",
        path: ["buttonText"],
      }),
    defaults: () => ({ mediaId: null, title: "", subtitle: "", buttonText: "", buttonTarget: "" }),
    migrations: {},
    summarize: (data) => str(data.title) || "Portada sin título",
    mediaIds: (data) => (typeof data.mediaId === "string" ? [data.mediaId] : []),
  },
  text: {
    label: "Texto",
    description: "Un título y un texto con negrita, listas y links.",
    version: 1,
    draft: textDraft,
    publish: textDraft.refine((value) => value.body.length > 0, {
      message: "Falta el texto",
      path: ["body"],
    }),
    defaults: () => ({ heading: "", body: "" }),
    migrations: {},
    summarize: (data) => str(data.heading) || str(data.body).slice(0, 60) || "Texto vacío",
    mediaIds: () => [],
  },
  image: {
    label: "Imagen",
    description: "Una foto de la biblioteca, con pie de foto y un link opcional.",
    version: 1,
    draft: imageDraft,
    publish: imageDraft.refine((value) => value.mediaId !== null, {
      message: "Elegí una imagen",
      path: ["mediaId"],
    }),
    defaults: () => ({ mediaId: null, caption: "", linkTarget: "" }),
    migrations: {},
    summarize: (data) => str(data.caption) || "Imagen",
    mediaIds: (data) => (typeof data.mediaId === "string" ? [data.mediaId] : []),
  },
} as const satisfies Record<string, BlockTypeDefinition>;

export type BlockType = keyof typeof BLOCK_TYPES;

export function isBlockType(value: string): value is BlockType {
  return Object.hasOwn(BLOCK_TYPES, value);
}

export const BLOCK_TYPE_LIST = (Object.keys(BLOCK_TYPES) as BlockType[]).map((type) => ({
  type,
  label: BLOCK_TYPES[type].label,
  description: BLOCK_TYPES[type].description,
}));

export interface Block {
  id: string;
  type: BlockType;
  schemaVersion: number;
  visible: boolean;
  data: Record<string, unknown>;
}

/** Un bloque nuevo, con los valores iniciales de su tipo. */
export function createBlock(type: BlockType): Block {
  const definition = BLOCK_TYPES[type];
  return {
    id: newId(),
    type,
    schemaVersion: definition.version,
    visible: true,
    data: definition.defaults(),
  };
}

/** Copia de un bloque con identificador nuevo. */
export function duplicateBlock(block: Block): Block {
  return { ...block, id: newId(), data: structuredClone(block.data) };
}

export interface BlockProblem {
  /** Posición del bloque (desde 1) o 0 si el problema es de toda la página. */
  position: number;
  message: string;
}

const envelope = z.object({
  id: z.string().refine(isId),
  type: z.string(),
  schemaVersion: z.number().int().min(1),
  visible: z.boolean(),
  data: z.record(z.string(), z.unknown()),
});

/** Lleva un bloque guardado a la versión actual de su esquema. `null` si su tipo ya no existe. */
export function migrateBlock(stored: {
  type: string;
  schemaVersion: number;
  data: Record<string, unknown>;
}): { schemaVersion: number; data: Record<string, unknown> } | null {
  if (!isBlockType(stored.type)) return null;
  const definition: BlockTypeDefinition = BLOCK_TYPES[stored.type];
  let { schemaVersion, data } = stored;
  while (schemaVersion < definition.version) {
    const step = definition.migrations[schemaVersion];
    if (!step) return null;
    data = step(data);
    schemaVersion++;
  }
  return schemaVersion === definition.version ? { schemaVersion, data } : null;
}

export type ParseBlocksResult =
  { ok: true; blocks: Block[] } | { ok: false; problems: BlockProblem[] };

/**
 * Valida los bloques de una página. `draft`: alcanza con que respeten los límites y los links seguros
 * (se puede guardar a medio hacer). `publish`: además tienen que tener todo lo obligatorio.
 */
export function parseBlocks(input: unknown, mode: "draft" | "publish"): ParseBlocksResult {
  if (!Array.isArray(input))
    return { ok: false, problems: [{ position: 0, message: "Los bloques no son válidos" }] };
  if (input.length > MAX_BLOCKS_PER_PAGE)
    return {
      ok: false,
      problems: [
        { position: 0, message: `Una página puede tener hasta ${MAX_BLOCKS_PER_PAGE} bloques` },
      ],
    };

  const problems: BlockProblem[] = [];
  const blocks: Block[] = [];
  const seen = new Set<string>();
  input.forEach((raw, index) => {
    const position = index + 1;
    const shell = envelope.safeParse(raw);
    if (!shell.success || !isBlockType(shell.data.type)) {
      problems.push({ position, message: "El bloque no es válido" });
      return;
    }
    if (seen.has(shell.data.id)) {
      problems.push({ position, message: "El bloque está repetido" });
      return;
    }
    seen.add(shell.data.id);
    const definition: BlockTypeDefinition = BLOCK_TYPES[shell.data.type];
    if (shell.data.schemaVersion !== definition.version) {
      problems.push({ position, message: "El bloque es de una versión vieja: recargá la página" });
      return;
    }
    const schema = mode === "publish" ? definition.publish : definition.draft;
    const parsed = schema.safeParse(shell.data.data);
    if (!parsed.success) {
      problems.push({
        position,
        message: `${definition.label}: ${parsed.error.issues[0]?.message ?? "datos no válidos"}`,
      });
      return;
    }
    blocks.push({
      id: shell.data.id,
      type: shell.data.type,
      schemaVersion: shell.data.schemaVersion,
      visible: shell.data.visible,
      data: parsed.data,
    });
  });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, blocks };
}

/**
 * Los bloques que se dibujan en la web: migrados a la versión actual, visibles y que pasan la
 * validación de borrador. Lo que no se puede abrir se omite sin romper la página.
 */
export function renderableBlocks(
  stored: readonly {
    id: string;
    type: string;
    schemaVersion: number;
    visible: boolean;
    data: Record<string, unknown>;
  }[],
): Block[] {
  const result: Block[] = [];
  for (const block of stored) {
    if (!block.visible) continue;
    const migrated = migrateBlock(block);
    if (!migrated || !isBlockType(block.type)) continue;
    const parsed = BLOCK_TYPES[block.type].draft.safeParse(migrated.data);
    if (!parsed.success) continue;
    result.push({ ...block, type: block.type, ...migrated, data: parsed.data });
  }
  return result;
}

/** Todos los medios que usan los bloques. */
export function blocksMediaIds(blocks: readonly Pick<Block, "type" | "data">[]): string[] {
  const ids = new Set<string>();
  for (const block of blocks)
    if (isBlockType(block.type))
      for (const id of BLOCK_TYPES[block.type].mediaIds(block.data)) ids.add(id);
  return [...ids];
}
