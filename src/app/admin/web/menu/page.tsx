import { asc } from "drizzle-orm";
import { pages } from "@/core/db/schema";
import { navTarget } from "@/core/web";
import { loadNavPages, loadNavRows } from "@/core/web/navigation-store";
import { NavigationManager } from "@/modules/web/components/navigation-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Menú de la web" };

export default async function MenuPage() {
  await requirePermission("web.manage");
  const db = getActionRuntime().getDb();
  const [rows, navPages, pageRows] = await Promise.all([
    loadNavRows(db),
    loadNavPages(db),
    db.select({ id: pages.id, title: pages.title }).from(pages).orderBy(asc(pages.title)),
  ]);
  return (
    <>
      <PageHeader
        title="Menú de la web"
        description="Las entradas de la cabecera y del pie. Sin entradas, la web usa su menú automático."
        helpTopic="editar-el-menu"
      />
      <NavigationManager
        items={rows.map((row) => ({ ...row, href: navTarget(row, navPages) }))}
        pages={pageRows.map((page) => ({
          ...page,
          published: navPages.get(page.id)?.published ?? false,
        }))}
      />
    </>
  );
}
