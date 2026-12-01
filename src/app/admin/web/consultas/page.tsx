import { listInquiries } from "@/modules/web/inquiries";
import { InquiriesManager } from "@/modules/web/components/inquiries-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Consultas de la web" };

export default async function InquiriesPage() {
  await requirePermission("web.manage");
  const inquiries = await listInquiries(getActionRuntime().getDb());
  return (
    <>
      <PageHeader
        title="Consultas de la web"
        description="Lo que escribe la gente en el formulario de consulta."
        helpTopic="consultas-de-la-web"
      />
      <InquiriesManager inquiries={inquiries} />
    </>
  );
}
