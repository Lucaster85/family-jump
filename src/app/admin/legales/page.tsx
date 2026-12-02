import Link from "next/link";
import { listLegalDocuments, visibleLegalKinds } from "@/core/consents";
import { enabledModules } from "@/core/modules";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { Card, CardText, CardTitle, PageHeader, StatusBadge } from "@/ui";

export const metadata = { title: "Textos legales" };

export default async function LegalDocumentsPage() {
  await requirePermission("legal.edit");
  const kinds = visibleLegalKinds(await enabledModules());
  const documents = await listLegalDocuments(getActionRuntime().getDb(), kinds);
  const date = (value: Date | null) =>
    value
      ? new Intl.DateTimeFormat("es-AR", {
          dateStyle: "short",
          timeZone: "America/Argentina/Buenos_Aires",
        }).format(value)
      : "";
  return (
    <>
      <PageHeader
        title="Textos legales"
        description="El deslinde que firman las familias, los términos y la privacidad de la web."
        helpTopic="textos-legales-y-versiones"
      />
      <ul className="flex flex-col gap-3">
        {documents.map((document) => (
          <li key={document.id}>
            <Link href={`/admin/legales/${document.id}`} className="block">
              <Card className="flex flex-col gap-1 hover:bg-muted">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="mr-auto">{document.name}</CardTitle>
                  {document.hasDraft ? (
                    <StatusBadge tone="info">Hay un borrador</StatusBadge>
                  ) : null}
                </div>
                <CardText className="text-sm">
                  {document.published
                    ? `Versión ${document.published.versionNumber}, vigente desde el ${date(document.published.publishedAt)}`
                    : "Sin publicar todavía"}
                  {" · "}
                  {document.requiresSignature ? "Se firma" : "Se acepta"}
                </CardText>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
