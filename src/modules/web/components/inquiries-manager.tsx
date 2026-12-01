"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  StatusBadge,
  useToast,
} from "@/ui";
import { deleteInquiryAction, markInquiryReadAction } from "../actions/inquiry-actions";
import type { InquiryView } from "../inquiries";

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(iso));

/** Bandeja de las consultas que llegan por la web: las nuevas arriba, con marca de leída y borrado. */
export function InquiriesManager({ inquiries }: { inquiries: InquiryView[] }) {
  const router = useRouter();
  const toast = useToast();
  const [removing, setRemoving] = React.useState<InquiryView | null>(null);
  const [pending, setPending] = React.useState(false);

  async function run(task: () => Promise<{ ok: boolean; message?: string }>, done?: string) {
    if (pending) return;
    setPending(true);
    const result = await task();
    setPending(false);
    if (!result.ok) return toast.show(result.message ?? "No se pudo hacer", "error");
    if (done) toast.show(done, "success");
    setRemoving(null);
    router.refresh();
  }

  if (inquiries.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay consultas"
        description="Las que lleguen por el formulario de la web aparecen acá."
      />
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {inquiries.map((inquiry) => (
        <li key={inquiry.id}>
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="mr-auto">{inquiry.name}</CardTitle>
              {!inquiry.read ? <StatusBadge tone="info">Nueva</StatusBadge> : null}
              <span className="text-sm text-muted-foreground">{formatDate(inquiry.createdAt)}</span>
            </div>
            <p className="flex flex-wrap gap-x-4 text-base font-semibold">
              {inquiry.email ? (
                <a href={`mailto:${inquiry.email}`} className="break-all text-brand underline">
                  {inquiry.email}
                </a>
              ) : null}
              {inquiry.phone ? (
                <a
                  href={`tel:${inquiry.phone.replace(/[^\d+]/g, "")}`}
                  className="text-brand underline"
                >
                  {inquiry.phone}
                </a>
              ) : null}
            </p>
            {/* El mensaje lo escribió un tercero: se muestra como texto, nunca como HTML. */}
            <CardText className="whitespace-pre-wrap break-words text-base text-foreground">
              {inquiry.message}
            </CardText>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={pending}
                onClick={() =>
                  void run(() => markInquiryReadAction({ id: inquiry.id, read: !inquiry.read }))
                }
              >
                {inquiry.read ? "Marcar como nueva" : "Marcar como leída"}
              </Button>
              <Button variant="outline" disabled={pending} onClick={() => setRemoving(inquiry)}>
                Borrar
              </Button>
            </div>
          </Card>
        </li>
      ))}

      <ConfirmDialog
        open={removing !== null}
        title="Borrar la consulta"
        message="Se borra con los datos de quien la escribió y no se puede deshacer."
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing)
            void run(() => deleteInquiryAction({ id: removing.id }), "Consulta borrada");
        }}
      />
    </ul>
  );
}
