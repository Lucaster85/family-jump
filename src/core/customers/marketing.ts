import { and, desc, eq } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { marketingConsents, staffMembers } from "../db/schema";
import {
  MARKETING_CHANNELS,
  marketingText,
  type MarketingChannel,
  type MarketingSource,
} from "./marketing-text";

export * from "./marketing-text";

export type MarketingChoices = Record<MarketingChannel, boolean>;

/** Estado actual: la última fila de cada canal; sin filas, no aceptó. */
export async function currentMarketingChoices(
  db: DbExecutor,
  customerId: string,
): Promise<MarketingChoices> {
  const result: MarketingChoices = { email: false, whatsapp: false };
  for (const channel of MARKETING_CHANNELS) {
    const [last] = await db
      .select({ action: marketingConsents.action })
      .from(marketingConsents)
      .where(
        and(eq(marketingConsents.customerId, customerId), eq(marketingConsents.channel, channel)),
      )
      .orderBy(desc(marketingConsents.createdAt), desc(marketingConsents.id))
      .limit(1);
    result[channel] = last?.action === "opt_in";
  }
  return result;
}

/**
 * Registra una elección. **Solo agrega una fila si el estado cambia**: repetir lo mismo no ensucia el
 * historial. Devuelve si cambió.
 */
export async function recordMarketingChoice(
  db: DbExecutor,
  params: {
    customerId: string;
    channel: MarketingChannel;
    optIn: boolean;
    source: MarketingSource;
    businessName: string;
  },
): Promise<boolean> {
  const current = await currentMarketingChoices(db, params.customerId);
  if (current[params.channel] === params.optIn) return false;
  await db.insert(marketingConsents).values({
    customerId: params.customerId,
    channel: params.channel,
    action: params.optIn ? "opt_in" : "opt_out",
    textShown: marketingText(params.channel, params.businessName),
    source: params.source,
  });
  return true;
}

/** Historial completo, del más nuevo al más viejo, con quién lo cargó si fue el personal. */
export async function marketingHistory(db: DbExecutor, customerId: string) {
  return db
    .select({
      id: marketingConsents.id,
      channel: marketingConsents.channel,
      action: marketingConsents.action,
      source: marketingConsents.source,
      textShown: marketingConsents.textShown,
      createdAt: marketingConsents.createdAt,
      staffFirstName: staffMembers.firstName,
      staffLastName: staffMembers.lastName,
    })
    .from(marketingConsents)
    .leftJoin(staffMembers, eq(staffMembers.id, marketingConsents.createdBy))
    .where(eq(marketingConsents.customerId, customerId))
    .orderBy(desc(marketingConsents.createdAt), desc(marketingConsents.id))
    .limit(100);
}
