import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { renderableBlocks } from "@/core/web";
import { getEditorState } from "@/core/web/page-store";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageView } from "@/modules/web/components/page-view";
import { withMedia } from "@/modules/web/pages";

export const metadata = { title: "Vista previa", robots: { index: false, follow: false } };

/**
 * Vista previa del borrador de una página, con el mismo marco y los mismos bloques que la web. Solo con
 * sesión del personal y permiso: sin ellos, la dirección no existe. Nunca se indexa.
 */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requirePermission("web.manage");
  const { id } = await params;
  const db = getActionRuntime().getDb();
  const state = await getEditorState(db, id);
  if (!state) notFound();
  const content = await withMedia(db, {
    page: state.page,
    blocks: renderableBlocks(state.blocks),
  });
  if (!content) notFound();
  return (
    <>
      <div
        role="status"
        className="sticky top-16 z-30 flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-base font-semibold text-amber-900"
      >
        <span>Vista previa del borrador: todavía no es lo que se ve en la web.</span>
        <Link href={`/admin/web/paginas/${id}`} className="underline">
          Volver al editor
        </Link>
      </div>
      <PageView content={content} />
    </>
  );
}
