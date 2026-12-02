import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPublicLegalText } from "@/core/consents";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { PublicLegalPage } from "@/modules/consents/components/public-legal-page";
import { getBusinessName } from "@/modules/_shared/brand";

async function load() {
  // Depende de la base: se arma en cada pedido, nunca al construir.
  await connection();
  if (!(await isModuleEnabled("consents"))) return null;
  return getPublicLegalText(getDb(), "web_terms");
}

export async function generateMetadata() {
  const text = await load();
  return { title: text ? `${text.name} | ${await getBusinessName()}` : "No encontrado" };
}

/** Texto vigente. Sin versión publicada (o con el módulo de consentimientos apagado), no existe. */
export default async function LegalPage() {
  const text = await load();
  if (!text) notFound();
  return <PublicLegalPage {...text} />;
}
