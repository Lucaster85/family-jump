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

const short = (label: string, max: number) =>
  z.string().trim().max(max, `${label} tiene como máximo ${max} caracteres`);

const cardItem = z.object({
  mediaId: mediaRef.nullable(),
  title: short("El título de la tarjeta", 60),
  text: short("El texto de la tarjeta", 120),
  linkTarget: link,
});
const cardsDraft = z.object({
  heading: short("El título", 80),
  items: z.array(cardItem).max(8, "Una grilla de tarjetas tiene hasta 8 tarjetas"),
});

const attractionItem = z.object({
  mediaId: mediaRef.nullable(),
  name: short("El nombre", 60),
  description: short("La descripción", 140),
});
const attractionsDraft = z.object({
  heading: short("El título", 80),
  items: z.array(attractionItem).max(24, "Hasta 24 atracciones"),
});

const galleryDraft = z.object({
  heading: short("El título", 80),
  mediaIds: z.array(mediaRef).max(12, "Una galería tiene hasta 12 fotos"),
});

const eventsDraft = z.object({
  title: short("El título", 80),
  body: z
    .string()
    .trim()
    .max(2000, "El texto tiene como máximo 2000 caracteres")
    .refine((value) => unsafeLinks(value).length === 0, "Hay un link que no es válido"),
  mediaId: mediaRef.nullable(),
  buttonText: short("El texto del botón", 30),
  buttonTarget: link,
});

/** `system:<clave>` (sección del sistema) o el identificador de una sección del local. Vacío: sin elegir. */
const faqRef = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^(system:[a-z0-9._-]{1,40}|[0-9A-Z]{26})$/.test(value),
    "La sección elegida no es válida",
  );
const faqDraft = z.object({ heading: short("El título", 80), sectionRef: faqRef });

const contactDraft = z.object({
  heading: short("El título", 80),
  showHours: z.boolean(),
  showSocial: z.boolean(),
});

const bookingDraft = z.object({
  heading: short("El título", 80),
  text: short("El texto", 160),
  buttonText: short("El texto del botón", 30),
});

const inquiryDraft = z.object({
  heading: short("El título", 80),
  intro: short("La introducción", 200),
});

const idRef = z.string().refine(isId, "La elección no es válida");
const buttonFields = {
  buttonText: short("El texto del botón", 30),
  buttonTarget: link,
};
const buttonPair = {
  check: (value: { buttonText: string; buttonTarget: string }) =>
    value.buttonText.length > 0 === value.buttonTarget.length > 0,
  message: "El botón necesita el texto y el link juntos (o ninguno de los dos)",
};

/** "Precios y packs" (etapa 3, CA7): lee el catálogo real; nunca muestra un precio distinto al que se cobra. */
const productsDraft = z.object({
  heading: short("El título", 80),
  productIds: z.array(idRef).max(8, "Un bloque de precios tiene hasta 8 productos"),
  priceDisplay: z.enum(["from", "detail"]),
  /** Vacía: las reglas de todas las sedes. */
  locationId: idRef.nullable(),
  ...buttonFields,
});

/** "Promociones" (etapa 3, CA7): las promociones activas marcadas para la web, en el orden de la lista. */
const promotionsDraft = z.object({
  heading: short("El título", 80),
  intro: short("La introducción", 160),
  locationId: idRef.nullable(),
  ...buttonFields,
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
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** Los `mediaId` de una lista de elementos (tarjetas, atracciones…). */
const itemMedia = (items: unknown, field: string): string[] =>
  arr(items).flatMap((item) => {
    const id = (item as Record<string, unknown> | null)?.[field];
    return typeof id === "string" ? [id] : [];
  });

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
  cards: {
    label: "Tarjetas",
    description: "Una grilla de tarjetas con foto, título y link: accesos o promociones.",
    version: 1,
    draft: cardsDraft,
    publish: cardsDraft
      .refine((value) => value.items.length > 0, {
        message: "Agregá al menos una tarjeta",
        path: ["items"],
      })
      .refine((value) => value.items.every((item) => item.title.length > 0), {
        message: "Cada tarjeta necesita un título",
        path: ["items"],
      }),
    defaults: () => ({ heading: "", items: [] }),
    migrations: {},
    summarize: (data) => str(data.heading) || `${arr(data.items).length} tarjetas`,
    mediaIds: (data) => itemMedia(data.items, "mediaId"),
  },
  attractions: {
    label: "Atracciones",
    description: "Una grilla de atracciones, cada una con foto, nombre y una línea de descripción.",
    version: 1,
    draft: attractionsDraft,
    publish: attractionsDraft
      .refine((value) => value.items.length > 0, {
        message: "Agregá al menos una atracción",
        path: ["items"],
      })
      .refine((value) => value.items.every((item) => item.name.length > 0), {
        message: "Cada atracción necesita un nombre",
        path: ["items"],
      }),
    defaults: () => ({ heading: "", items: [] }),
    migrations: {},
    summarize: (data) => str(data.heading) || `${arr(data.items).length} atracciones`,
    mediaIds: (data) => itemMedia(data.items, "mediaId"),
  },
  gallery: {
    label: "Galería",
    description: "Varias fotos de la biblioteca en una grilla.",
    version: 1,
    draft: galleryDraft,
    publish: galleryDraft.refine((value) => value.mediaIds.length > 0, {
      message: "Elegí al menos una foto",
      path: ["mediaIds"],
    }),
    defaults: () => ({ heading: "", mediaIds: [] }),
    migrations: {},
    summarize: (data) => str(data.heading) || `${arr(data.mediaIds).length} fotos`,
    mediaIds: (data) => arr(data.mediaIds).filter((id): id is string => typeof id === "string"),
  },
  events: {
    label: "Cumpleaños y eventos",
    description: "Un título, un texto, una foto y un botón: para cumpleaños, eventos o grupos.",
    version: 1,
    draft: eventsDraft,
    publish: eventsDraft
      .refine((value) => value.title.length > 0, { message: "Falta el título", path: ["title"] })
      .refine((value) => value.buttonText.length > 0 === value.buttonTarget.length > 0, {
        message: "El botón necesita el texto y el link juntos (o ninguno de los dos)",
        path: ["buttonText"],
      }),
    defaults: () => ({ title: "", body: "", mediaId: null, buttonText: "", buttonTarget: "" }),
    migrations: {},
    summarize: (data) => str(data.title) || "Sin título",
    mediaIds: (data) => (typeof data.mediaId === "string" ? [data.mediaId] : []),
  },
  faq: {
    label: "Preguntas frecuentes",
    description: "Las preguntas de una sección de la ayuda de la web, sin cargarlas dos veces.",
    version: 1,
    draft: faqDraft,
    publish: faqDraft.refine((value) => value.sectionRef.length > 0, {
      message: "Elegí la sección de preguntas",
      path: ["sectionRef"],
    }),
    defaults: () => ({ heading: "", sectionRef: "" }),
    migrations: {},
    summarize: (data) => str(data.heading) || "Preguntas frecuentes",
    mediaIds: () => [],
  },
  contact: {
    label: "Contacto y mapa",
    description: "Dirección con «cómo llegar», teléfono, WhatsApp, email y horarios del negocio.",
    version: 1,
    draft: contactDraft,
    publish: contactDraft,
    defaults: () => ({ heading: "Dónde estamos", showHours: true, showSocial: true }),
    migrations: {},
    summarize: (data) => str(data.heading) || "Contacto",
    mediaIds: () => [],
  },
  booking: {
    label: "Botón de reserva",
    description:
      "Una invitación a reservar. Se muestra solo si hay una dirección de reserva configurada.",
    version: 1,
    draft: bookingDraft,
    publish: bookingDraft.refine((value) => value.buttonText.length > 0, {
      message: "Falta el texto del botón",
      path: ["buttonText"],
    }),
    defaults: () => ({ heading: "", text: "", buttonText: "Reservar" }),
    migrations: {},
    summarize: (data) => str(data.heading) || str(data.buttonText) || "Botón de reserva",
    mediaIds: () => [],
  },
  products: {
    label: "Precios y packs",
    description:
      "Productos del catálogo con su precio real: «Desde $X» o el detalle por día. Cambian solos cuando cambia un precio.",
    version: 1,
    draft: productsDraft,
    publish: productsDraft
      .refine((value) => value.productIds.length > 0, {
        message: "Elegí al menos un producto",
        path: ["productIds"],
      })
      .refine(buttonPair.check, { message: buttonPair.message, path: ["buttonText"] }),
    defaults: () => ({
      heading: "Precios",
      productIds: [],
      priceDisplay: "from",
      locationId: null,
      buttonText: "",
      buttonTarget: "",
    }),
    migrations: {},
    summarize: (data) => str(data.heading) || `${arr(data.productIds).length} productos`,
    mediaIds: () => [],
  },
  promotions: {
    label: "Promociones",
    description:
      "Las promociones activas marcadas «Mostrar en la web», hasta 8. Aparecen y desaparecen solas.",
    version: 1,
    draft: promotionsDraft,
    publish: promotionsDraft.refine(buttonPair.check, {
      message: buttonPair.message,
      path: ["buttonText"],
    }),
    defaults: () => ({
      heading: "Promociones",
      intro: "",
      locationId: null,
      buttonText: "",
      buttonTarget: "",
    }),
    migrations: {},
    summarize: (data) => str(data.heading) || "Promociones",
    mediaIds: () => [],
  },
  inquiry: {
    label: "Formulario de consulta",
    description:
      "Un formulario para que escriban. Las consultas llegan a la bandeja del sistema. Se muestra solo si está configurada la protección contra robots.",
    version: 1,
    draft: inquiryDraft,
    publish: inquiryDraft,
    defaults: () => ({ heading: "Escribinos", intro: "" }),
    migrations: {},
    summarize: (data) => str(data.heading) || "Formulario de consulta",
    mediaIds: () => [],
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

/**
 * Saca de los bloques las referencias a medios que ya no existen en la biblioteca: un `mediaId` suelto
 * pasa a `null` y de una lista de `mediaIds` se quita. Sirve al restaurar una versión vieja. Devuelve los
 * bloques limpios y cuántas referencias se sacaron.
 */
export function dropMissingMedia<T extends { data: Record<string, unknown> }>(
  blocks: readonly T[],
  existing: ReadonlySet<string>,
): { blocks: T[]; removed: number } {
  let removed = 0;
  const clean = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(clean);
    if (value && typeof value === "object") {
      const entry: Record<string, unknown> = {};
      for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
        if (key === "mediaId" && typeof inner === "string" && !existing.has(inner)) {
          removed++;
          entry[key] = null;
        } else if (key === "mediaIds" && Array.isArray(inner)) {
          const kept = inner.filter((id) => typeof id !== "string" || existing.has(id));
          removed += inner.length - kept.length;
          entry[key] = kept;
        } else {
          entry[key] = clean(inner);
        }
      }
      return entry;
    }
    return value;
  };
  return {
    blocks: blocks.map((block) => ({
      ...block,
      data: clean(block.data) as Record<string, unknown>,
    })),
    removed,
  };
}
