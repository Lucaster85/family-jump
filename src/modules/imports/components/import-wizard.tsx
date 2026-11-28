"use client";

import * as React from "react";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  ErrorState,
  LoadingState,
  StatusBadge,
  useToast,
} from "@/ui";
import {
  cancelImportAction,
  confirmImportAction,
  getImportStatusAction,
  uploadImportAction,
} from "../actions/import-actions";

type Status = {
  id: string;
  status: string;
  filename: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  errors: { row: number; column: string; message: string }[];
  note: string | null;
};

/**
 * Importación en tres pasos: subir el archivo, revisar lo que encontramos y confirmar.
 * Reutilizable para cualquier tipo de importador.
 */
export function ImportWizard({
  type,
  label,
  columns,
}: {
  type: string;
  label: string;
  columns: string[];
}) {
  const toast = useToast();
  const [job, setJob] = React.useState<Status | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>();

  const refresh = React.useCallback(async (id: string) => {
    const result = await getImportStatusAction({ id });
    if (result.ok) setJob(result.data);
    else setError(result.message);
  }, []);

  // Mientras se valida o se importa, se consulta el estado cada dos segundos.
  React.useEffect(() => {
    if (!job || !["uploaded", "validating", "importing"].includes(job.status)) return;
    const timer = setInterval(() => void refresh(job.id), 2000);
    return () => clearInterval(timer);
  }, [job, refresh]);

  async function upload(file: File) {
    setBusy(true);
    setError(undefined);
    const result = await uploadImportAction({ type, file });
    if (!result.ok) setError(result.message);
    else await refresh(result.data.id);
    setBusy(false);
  }

  async function act(action: typeof confirmImportAction | typeof cancelImportAction, done: string) {
    if (!job || busy) return;
    setBusy(true);
    const result = await action({ id: job.id });
    if (!result.ok) setError(result.message);
    else {
      toast.show(done, "success");
      await refresh(job.id);
    }
    setBusy(false);
  }

  if (error && !job) return <ErrorState description={error} onRetry={() => setError(undefined)} />;

  // Paso 1: subir
  if (!job) {
    return (
      <Card className="flex flex-col gap-3">
        <CardTitle>Importar: {label}</CardTitle>
        <CardText>
          Subí un archivo CSV o una planilla de Excel con las columnas: {columns.join(", ")}.
        </CardText>
        <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-ui bg-brand px-4 text-base font-semibold text-brand-foreground">
          {busy ? "Subiendo…" : "Elegir archivo"}
          <input
            type="file"
            accept=".csv,.xlsx"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = "";
            }}
          />
        </label>
      </Card>
    );
  }

  // Paso 2 y 3: revisar y confirmar
  if (["uploaded", "validating"].includes(job.status))
    return <LoadingState label="Revisando el archivo…" />;
  if (job.status === "importing") return <LoadingState label="Importando…" />;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <CardTitle>{job.filename}</CardTitle>
        <StatusBadge
          tone={job.status === "done" ? "success" : job.status === "ready" ? "info" : "danger"}
        >
          {{
            ready: "Para revisar",
            done: "Importada",
            failed: "Con problemas",
            cancelled: "Cancelada",
          }[job.status] ?? job.status}
        </StatusBadge>
      </div>
      {job.note ? <CardText>{job.note}</CardText> : null}
      {job.totalRows > 0 ? (
        <CardText>
          {job.validRows} filas están bien
          {job.errorRows > 0 ? ` y ${job.errorRows} tienen errores (se omiten)` : ""}.
        </CardText>
      ) : null}
      {job.errors.length > 0 ? (
        <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
          {job.errors.map((item, index) => (
            <li key={index} className="rounded-ui bg-muted px-3 py-2">
              Fila {item.row}, columna «{item.column}»: {item.message}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      {job.status === "ready" ? (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => act(cancelImportAction, "Importación cancelada")}
          >
            Cancelar
          </Button>
          <Button
            disabled={busy || job.validRows === 0}
            onClick={() => act(confirmImportAction, "Importando…")}
          >
            Importar {job.validRows} filas
          </Button>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setJob(null)}>
          Importar otro archivo
        </Button>
      )}
    </Card>
  );
}
