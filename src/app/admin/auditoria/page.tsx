import Link from "next/link";
import { listAuditActions, listAuditLog } from "@/core/audit";
import { AuditFilters } from "@/modules/audit/components/audit-filters";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { Card, CardText, CardTitle, EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Auditoría" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("audit.view");
  const params = await searchParams;
  const db = getActionRuntime().getDb();
  const page = Number(one(params.pagina)) || 1;
  const actorId = one(params.persona);
  const [result, actions, filteredActor] = await Promise.all([
    listAuditLog(db, {
      page,
      action: one(params.accion) || undefined,
      actorId: actorId || undefined,
    }),
    listAuditActions(db),
    Promise.resolve(actorId ?? undefined),
  ]);

  return (
    <>
      <PageHeader
        title="Auditoría"
        description="Qué se hizo en el sistema: acciones sensibles, de la más reciente a la más antigua."
        helpTopic="auditoria"
      />
      <div className="flex flex-col gap-3">
        <div className="flex justify-end">
          <AuditFilters actions={actions} actorLabel={filteredActor} />
        </div>
        {result.rows.length === 0 ? (
          <EmptyState title="No hay registros" description="Probá con otros filtros." />
        ) : (
          <ul className="flex flex-col gap-3">
            {result.rows.map((row) => (
              <li key={row.id}>
                <Link href={`/admin/auditoria/${row.id}`}>
                  <Card className="flex flex-col gap-1">
                    <CardTitle>{row.action}</CardTitle>
                    <CardText>
                      {row.entityType}
                      {row.reason ? ` · ${row.reason}` : ""}
                    </CardText>
                    <CardText className="text-sm">
                      {row.createdAt.toLocaleString("es-AR", {
                        timeZone: "America/Argentina/Buenos_Aires",
                      })}{" "}
                      ·{" "}
                      {row.actorType === "system"
                        ? "El sistema"
                        : (row.actorStaffMemberId ?? row.actorUserId)}
                    </CardText>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {result.pageCount > 1 ? (
          <p className="text-center text-sm text-muted-foreground">
            Página {result.page} de {result.pageCount}
            {result.page > 1 ? (
              <>
                {" · "}
                <Link
                  className="font-medium text-brand"
                  href={`/admin/auditoria?pagina=${result.page - 1}`}
                >
                  Anterior
                </Link>
              </>
            ) : null}
            {result.page < result.pageCount ? (
              <>
                {" · "}
                <Link
                  className="font-medium text-brand"
                  href={`/admin/auditoria?pagina=${result.page + 1}`}
                >
                  Siguiente
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </>
  );
}
