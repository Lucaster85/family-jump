import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { loadPreview } from "@/core/web/page-store";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageView } from "@/modules/web/components/page-view";
import { withMedia } from "@/modules/web/pages";

export const metadata = { title: "Vista previa", robots: { index: false, follow: false } };

/**
 * Vista previa del borrador de una página, con el mismo marco y los mismos bloques que la web. Solo con
 * sesión del personal y permiso: sin ellos, la dirección no existe. Nunca se indexa.
 */
export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  await connection();
  await requirePermission("web.manage");
  const { id } = await params;
  const { version } = await searchParams;
  const db = getActionRuntime().getDb();
  // Con `?version=` se ve una versión del historial; sin él, el borrador.
  const content = await withMedia(db, await loadPreview(db, id, version));
  if (!content) notFound();
  return (
    <>
      <div
        role="status"
        className="sticky top-16 z-30 flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-base font-semibold text-amber-900"
      >
        <span>
          {version
            ? "Vista previa de una versión anterior: no es lo que se ve en la web."
            : "Vista previa del borrador: todavía no es lo que se ve en la web."}
        </span>
        <Link href={`/admin/web/paginas/${id}`} className="underline">
          Volver al editor
        </Link>
      </div>
      <PageView content={content} />
    </>
  );
}
