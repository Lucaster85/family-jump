import { notFound } from "next/navigation";
import { connection } from "next/server";
import { headers } from "next/headers";
import { isModuleEnabled } from "@/core/modules";
import { markdownToText } from "@/core/web";
import { getBusinessName } from "@/modules/_shared/brand";
import { loadPublicFaq } from "@/modules/web/faq";
import { EmptyState, FaqBrowser } from "@/ui";

export async function generateMetadata() {
  return {
    title: `Preguntas frecuentes | ${await getBusinessName()}`,
    description: "Cómo se hace cada paso, explicado de forma simple.",
  };
}

/** Página pública de ayuda. Con el módulo de la web apagado, no existe. */
export default async function FaqPage() {
  // Depende de la base y de la configuración: se arma en cada pedido, nunca al construir.
  await connection();
  if (!(await isModuleEnabled("cms"))) notFound();
  const sections = await loadPublicFaq();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Datos estructurados para los buscadores. El texto va escapado para que no pueda cerrar la etiqueta.
  const structured = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: sections.flatMap((section) =>
      section.entries.map((entry) => ({
        "@type": "Question",
        name: entry.question,
        acceptedAnswer: { "@type": "Answer", text: markdownToText(entry.answer) },
      })),
    ),
  }).replace(/</g, "\\u003c");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-extrabold tracking-tight text-brand sm:text-5xl">
        Preguntas frecuentes
      </h1>
      {sections.length === 0 ? (
        <EmptyState title="Todavía no hay preguntas" description="Escribinos y te ayudamos." />
      ) : (
        <FaqBrowser sections={sections} />
      )}
      {sections.length > 0 ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: structured }}
        />
      ) : null}
    </div>
  );
}
