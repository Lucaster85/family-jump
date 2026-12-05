import { inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { listActiveLocations } from "@/core/catalog";
import { products } from "@/core/db/schema";
import { isBlockType, migrateBlock, type Block } from "@/core/web/blocks";
import { getEditorState, listVersions } from "@/core/web/page-store";
import { PageEditor } from "@/modules/web/components/page-editor";
import { loadAdminFaq } from "@/modules/web/faq";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Editar página" };

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("web.manage");
  const { id } = await params;
  const db = getActionRuntime().getDb();
  const state = await getEditorState(db, id);
  if (!state) notFound();

  // Los bloques guardados con un esquema viejo se llevan al actual; los de un tipo que ya no existe se omiten.
  const blocks: Block[] = state.blocks.flatMap((stored) => {
    const migrated = migrateBlock(stored);
    return migrated && isBlockType(stored.type)
      ? [{ ...stored, type: stored.type, ...migrated }]
      : [];
  });

  // Nombres de los productos que usan los bloques de precios (y si ya no se venden), y las sedes activas.
  const productIds = [
    ...new Set(
      blocks.flatMap((block) =>
        block.type === "products" && Array.isArray(block.data.productIds)
          ? (block.data.productIds as unknown[]).filter(
              (id): id is string => typeof id === "string",
            )
          : [],
      ),
    ),
  ];
  const [productRows, locations] = await Promise.all([
    productIds.length
      ? db
          .select({ id: products.id, name: products.name, archivedAt: products.archivedAt })
          .from(products)
          .where(inArray(products.id, productIds))
      : Promise.resolve([]),
    listActiveLocations(db),
  ]);

  return (
    <>
      <PageHeader
        title={state.page.title}
        description="Agregá bloques, ordenalos y publicá cuando esté listo."
        helpTopic="crear-y-publicar-una-pagina"
      />
      <PageEditor
        page={{
          id: state.page.id,
          title: state.page.title,
          slug: state.page.slug,
          isHome: state.page.isHome,
          state: state.state,
          seoTitle: state.page.seoTitle ?? "",
          seoDescription: state.page.seoDescription ?? "",
          seoImageId: state.page.seoImageId,
        }}
        versions={(await listVersions(db, id)).map((version) => ({
          ...version,
          publishedAt: version.publishedAt.toISOString(),
        }))}
        initialBlocks={blocks}
        media={await listMedia(db)}
        catalog={{
          products: Object.fromEntries(
            productRows.map((p) => [p.id, { name: p.name, archived: p.archivedAt !== null }]),
          ),
          locations,
        }}
        faqSections={(await loadAdminFaq(db)).map((section) => ({
          ref: section.systemKey ? `system:${section.systemKey}` : section.id,
          name: section.name,
        }))}
      />
    </>
  );
}
