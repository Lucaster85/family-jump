import { notFound } from "next/navigation";
import { getAuditEntry } from "@/core/audit";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { Card, CardText, CardTitle, PageHeader } from "@/ui";

export const metadata = { title: "Detalle de auditoría" };

function Json({ title, value }: { title: string; value: unknown }) {
  return (
    <Card className="flex flex-col gap-2">
      <CardTitle>{title}</CardTitle>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words text-sm">
        {value === null || value === undefined ? "—" : JSON.stringify(value, null, 2)}
      </pre>
    </Card>
  );
}

export default async function AuditDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("audit.view");
  const { id } = await params;
  const entry = await getAuditEntry(getActionRuntime().getDb(), id);
  if (!entry) notFound();
  return (
    <>
      <PageHeader
        title={entry.action}
        description={`${entry.entityType}${entry.entityId ? ` · ${entry.entityId}` : ""}`}
        helpTopic="auditoria"
      />
      <div className="flex flex-col gap-3">
        <Card className="flex flex-col gap-1">
          <CardText>
            {entry.createdAt.toLocaleString("es-AR", {
              timeZone: "America/Argentina/Buenos_Aires",
            })}
          </CardText>
          <CardText>
            Hecho por:{" "}
            {entry.actorType === "system"
              ? "el sistema"
              : (entry.actorStaffMemberId ?? entry.actorUserId)}
          </CardText>
          {entry.authorizedByStaffMemberId ? (
            <CardText>Autorizado por: {entry.authorizedByStaffMemberId}</CardText>
          ) : null}
          {entry.reason ? <CardText>Motivo: {entry.reason}</CardText> : null}
        </Card>
        <Json title="Antes" value={entry.before} />
        <Json title="Después" value={entry.after} />
      </div>
    </>
  );
}
