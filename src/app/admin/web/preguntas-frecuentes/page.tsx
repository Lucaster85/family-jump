import { loadAdminFaq } from "@/modules/web/faq";
import { FaqManager } from "@/modules/web/components/faq-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { PageHeader } from "@/ui";

export const metadata = { title: "Preguntas frecuentes de la web" };

export default async function FaqAdminPage() {
  await requirePermission("faq.manage");
  const sections = await loadAdminFaq();
  return (
    <>
      <PageHeader
        title="Preguntas frecuentes de la web"
        description="Ordená, ocultá y agregá las preguntas que se ven en la web. Las del sistema se actualizan solas."
        helpTopic="preguntas-frecuentes-de-la-web"
      />
      <FaqManager sections={sections} />
    </>
  );
}
