import { listPages } from "@/core/web/page-store";
import { PagesManager } from "@/modules/web/components/pages-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Páginas de la web" };

export default async function PagesPage() {
  await requirePermission("web.manage");
  const pages = await listPages(getActionRuntime().getDb());
  return (
    <>
      <PageHeader
        title="Páginas de la web"
        description="Armá las páginas con bloques. Lo que editás no se ve en la web hasta que publicás."
        helpTopic="crear-y-publicar-una-pagina"
      />
      <PagesManager
        pages={pages.map(({ id, slug, title, isHome, state }) => ({
          id,
          slug,
          title,
          isHome,
          state,
        }))}
      />
    </>
  );
}
