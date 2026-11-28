import "@/modules/_shared/importers";
import { allImporters } from "@/core/imports";
import { listImportJobs } from "@/core/imports/service";
import { ImportWizard } from "@/modules/imports/components/import-wizard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { requirePermission } from "@/modules/_shared/guard";
import { Card, CardText, CardTitle, EmptyState, PageHeader, StatusBadge } from "@/ui";

export const metadata = { title: "Importaciones" };

const STATUS_LABEL: Record<string, string> = {
  uploaded: "Subida",
  validating: "Revisando",
  ready: "Para revisar",
  importing: "Importando",
  done: "Importada",
  failed: "Con problemas",
  cancelled: "Cancelada",
};

export default async function ImportsPage() {
  const runtime = getActionRuntime();
  const session = await runtime.getStaffSession();
  const context = runtime.getAuthContext(session);
  // Cada importador declara su permiso: se muestran solo los que esta persona puede usar.
  const { authorize } = await import("@/core/auth/authorize");
  const available = [];
  for (const importer of allImporters()) {
    try {
      await authorize(context, importer.permission);
      available.push(importer);
    } catch {
      // Sin permiso: no se muestra.
    }
  }
  if (available.length === 0) await requirePermission("settings.manage");

  const jobs = await listImportJobs(runtime.getDb(), { types: available.map((i) => i.type) });
  return (
    <>
      <PageHeader
        title="Importaciones"
        description="Cargá planillas y revisá el historial."
        helpTopic="importar-una-planilla"
      />
      <div className="flex flex-col gap-4">
        {available.map((importer) => (
          <ImportWizard
            key={importer.type}
            type={importer.type}
            label={importer.label}
            columns={importer.columns.map((c) => c.label)}
          />
        ))}
        <h2 className="pt-2 text-xl font-semibold">Historial</h2>
        {jobs.length === 0 ? (
          <EmptyState
            title="Todavía no hay importaciones"
            description="Cuando subas una planilla, la vas a ver acá."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {jobs.map((job) => (
              <li key={job.id}>
                <Card className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="truncate">{job.originalFilename}</CardTitle>
                    <CardText>
                      {job.validRows} bien · {job.errorRows} con error ·{" "}
                      {job.createdAt.toLocaleDateString("es-AR")}
                    </CardText>
                  </div>
                  <StatusBadge
                    tone={
                      job.status === "done"
                        ? "success"
                        : job.status === "failed"
                          ? "danger"
                          : "neutral"
                    }
                  >
                    {STATUS_LABEL[job.status] ?? job.status}
                  </StatusBadge>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
