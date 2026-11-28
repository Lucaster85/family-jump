import { HELP_TOPICS } from "@/content/help";
import { HelpCenter } from "@/modules/help/components/help-center";
import { PageHeader } from "@/ui";

export const metadata = { title: "Ayuda" };

/** Centro de ayuda: sin filtro por rol (la ayuda no muestra datos): todas las personas del personal ven todos los temas. */
export default function HelpPage() {
  return (
    <>
      <PageHeader
        title="Ayuda"
        description="Cómo se hace cada cosa, paso a paso."
        helpTopic="como-usar-la-ayuda"
      />
      <HelpCenter topics={HELP_TOPICS} />
    </>
  );
}
