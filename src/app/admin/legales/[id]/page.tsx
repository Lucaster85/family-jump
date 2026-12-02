import { notFound } from "next/navigation";
import { getLegalDocumentDetail, visibleLegalKinds, type LegalKind } from "@/core/consents";
import { businessTimeZone } from "@/core/hours";
import { isId } from "@/core/ids";
import { enabledModules } from "@/core/modules";
import { LegalEditor, type LegalVersionView } from "@/modules/consents/components/legal-editor";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Texto legal" };

type VersionRow = NonNullable<
  Awaited<ReturnType<typeof getLegalDocumentDetail>>
>["history"][number];
const view = (row: VersionRow): LegalVersionView => ({
  id: row.id,
  versionNumber: row.versionNumber,
  content: row.content,
  status: row.status,
  requiresResign: row.requiresResign,
  changeNote: row.changeNote,
  publishedAt: row.publishedAt?.toISOString() ?? null,
  publishedBy: row.publishedBy,
});

export default async function LegalDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("legal.edit");
  const { id } = await params;
  if (!isId(id)) notFound();
  const db = getActionRuntime().getDb();
  const detail = await getLegalDocumentDetail(db, id);
  if (!detail) notFound();
  if (!visibleLegalKinds(await enabledModules()).includes(detail.document.kind as LegalKind))
    notFound();
  const [canPublish, timeZone] = await Promise.all([
    hasPermission("legal.publish"),
    businessTimeZone(db),
  ]);
  const { document } = detail;
  return (
    <>
      <PageHeader
        title={document.name}
        description={document.requiresSignature ? "Se firma" : "Se acepta"}
        helpTopic="textos-legales-y-versiones"
      />
      <LegalEditor
        id={document.id}
        name={document.name}
        requiresSignature={document.requiresSignature}
        validityDays={document.validityDays}
        draft={detail.draft ? view(detail.draft) : null}
        published={detail.published ? view(detail.published) : null}
        history={detail.history.map(view)}
        canPublish={canPublish}
        timeZone={timeZone}
      />
    </>
  );
}
