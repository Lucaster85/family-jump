"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { formatMoney } from "@/core/money";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  FoldSection,
  QrCode,
  StatusBadge,
  TextField,
  useToast,
} from "@/ui";
import { ApprovalDialog } from "@/modules/staff-auth/components/approval-dialog";
import {
  previewBookingDiscountAction,
  setBookingDiscountAction,
} from "../actions/discount-actions";
import { DiscountSheet, type DiscountDraft } from "./discount-sheet";
import {
  getBookingFamilyAction,
  updateBookingNotesAction,
  updateBookingParticipantsAction,
} from "../actions/reception-actions";

export interface BookingDocumentView {
  id: string;
  kind: string;
  number: number;
  dateText: string;
  reason: string | null;
  total: string;
  items: {
    id: string;
    productName: string;
    variantName: string | null;
    quantity: number;
    total: string;
    children: { id: string; productName: string; quantity: number }[];
    discounts: { id: string; label: string; amount: string; reason: string | null }[];
  }[];
}

/** Los documentos de una reserva en orden: ventas y notas de crédito, con sus líneas y descuentos. */
export function BookingDocuments({
  documents,
  payments,
}: {
  documents: BookingDocumentView[];
  payments: { id: string; amount: string; dateText: string; method: string }[];
}) {
  return (
    <FoldSection title={`Documentos (${documents.length})`}>
      {documents.length === 0 ? (
        <p className="text-base text-muted-foreground">
          Todavía no hay venta: la reserva está esperando el pago.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {documents.map((doc) => (
            <li key={doc.id}>
              <Card className="flex flex-col gap-2 p-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  <CardTitle className="mr-auto text-base">
                    {doc.kind === "credit" ? "Nota de crédito" : "Venta"} {doc.number}
                  </CardTitle>
                  <span className="font-semibold">{formatMoney(doc.total)}</span>
                </div>
                <CardText className="text-sm">
                  {doc.dateText}
                  {doc.reason ? ` · ${doc.reason}` : ""}
                </CardText>
                <ul className="flex flex-col gap-1 text-sm">
                  {doc.items.map((item) => (
                    <li key={item.id}>
                      <div className="flex justify-between gap-2">
                        <span className="break-words">
                          {item.productName}
                          {item.variantName ? ` ${item.variantName}` : ""} ×{item.quantity}
                        </span>
                        <span>{formatMoney(item.total)}</span>
                      </div>
                      {item.children.map((child) => (
                        <p key={child.id} className="pl-3 text-muted-foreground">
                          Incluye {child.productName} ×{child.quantity}
                        </p>
                      ))}
                      {item.discounts.map((d) => (
                        <p key={d.id} className="pl-3 text-muted-foreground">
                          {d.label} · {formatMoney(d.amount)}
                          {d.reason ? ` · ${d.reason}` : ""}
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              </Card>
            </li>
          ))}
        </ol>
      )}
      {payments.length ? (
        <div className="flex flex-col gap-1">
          <p className="font-semibold">Cobros</p>
          <ul className="text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span>
                  {p.dateText} · {p.method}
                </span>
                <span>{formatMoney(p.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </FoldSection>
  );
}

/** Editar quiénes saltan (de la familia del responsable). */
export function ParticipantsEditor({
  code,
  customerId,
  selected,
  persons,
  editable,
}: {
  code: string;
  customerId: string | null;
  selected: string[];
  persons: number;
  editable: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [open, setOpen] = React.useState(false);
  const [family, setFamily] = React.useState<{ id: string; name: string }[] | null>(null);
  const [chosen, setChosen] = React.useState(selected);
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  if (!customerId || !editable) return null;

  async function start() {
    setOpen(true);
    const result = await getBookingFamilyAction({ customerId: customerId! });
    if (result.ok) setFamily(result.data);
    else setError(result.message);
  }

  async function save() {
    if (pending) return;
    setPending(true);
    const result = await updateBookingParticipantsAction({ code, participantIds: chosen });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Participantes guardados", "success");
    setOpen(false);
    router.refresh();
  }

  if (!open)
    return (
      <Button variant="outline" onClick={() => void start()}>
        Cambiar quiénes saltan
      </Button>
    );
  return (
    <div className="flex flex-col gap-2">
      {family === null ? (
        <p className="text-base text-muted-foreground">Cargando la familia…</p>
      ) : (
        family.map((member) => (
          <CheckboxField
            key={member.id}
            id={`${uid}-${member.id}`}
            label={member.name}
            checked={chosen.includes(member.id)}
            onCheckedChange={(checked) =>
              setChosen((list) =>
                checked ? [...list, member.id] : list.filter((id) => id !== member.id),
              )
            }
          />
        ))
      )}
      <p className="text-sm text-muted-foreground">
        {Math.max(0, persons - chosen.length)} sin nombre
      </p>
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => void save()}>
          Guardar
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/** Las notas internas de la reserva (nunca se ven en la web). */
export function NotesEditor({
  code,
  notes,
  editable,
}: {
  code: string;
  notes: string | null;
  editable: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [value, setValue] = React.useState(notes ?? "");
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  async function save() {
    if (pending) return;
    setPending(true);
    const result = await updateBookingNotesAction({ code, notes: value });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Notas guardadas", "success");
    router.refresh();
  }
  return (
    <FoldSection title="Notas internas">
      {editable ? (
        <>
          <TextField
            id={`${uid}-notes`}
            label="Notas"
            maxLength={500}
            value={value}
            hint="No las ve el cliente."
            onChange={(event) => setValue(event.target.value)}
          />
          {error ? (
            <p role="alert" className="text-base font-medium text-danger">
              {error}
            </p>
          ) : null}
          <div>
            <Button variant="outline" disabled={pending} onClick={() => void save()}>
              Guardar notas
            </Button>
          </div>
        </>
      ) : (
        <p className="text-base">{notes || "Sin notas."}</p>
      )}
    </FoldSection>
  );
}

export function BookingQr({ code }: { code: string }) {
  return (
    <FoldSection title="Código QR">
      <QrCode value={code} label={`Código de la reserva ${code}`} />
    </FoldSection>
  );
}

export function BalanceBadge({ label, state }: { label: string; state: string }) {
  const tone =
    state === "to_collect"
      ? "warning"
      : state === "to_refund"
        ? "danger"
        : state === "paid"
          ? "success"
          : "neutral";
  return (
    <StatusBadge tone={tone} className="text-base">
      {label}
    </StatusBadge>
  );
}

/**
 * "Hacer un descuento" en una reserva confirmada sin cobros (RS7): la vista previa la calcula el
 * servidor; si supera el tope de quien opera, pide la autorización con PIN de alguien con un tope mayor.
 */
export function BookingDiscountButton({
  code,
  lines,
}: {
  code: string;
  lines: { index: number; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [approving, setApproving] = React.useState<DiscountDraft | null>(null);
  const [idempotencyKey, setKey] = React.useState(() => crypto.randomUUID());

  async function apply(draft: DiscountDraft, token?: string) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await setBookingDiscountAction(
      { code, discount: draft },
      { idempotencyKey, approvalToken: token },
    );
    setPending(false);
    if (!result.ok) {
      if (result.code === "approval_required") return setApproving(draft);
      return setError(result.message);
    }
    toast.show("Descuento aplicado", "success");
    setOpen(false);
    setApproving(null);
    setKey(crypto.randomUUID());
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Hacer un descuento
      </Button>
      <DiscountSheet
        open={open && approving === null}
        onOpenChange={setOpen}
        lines={lines}
        pending={pending}
        error={error}
        preview={async (draft) => {
          const result = await previewBookingDiscountAction({ code, discount: draft });
          return result.ok ? result.data : { error: result.message };
        }}
        onApply={(draft, needsAuthorization) =>
          needsAuthorization ? setApproving(draft) : void apply(draft)
        }
      />
      <ApprovalDialog
        open={approving !== null}
        kind="authorize"
        title="Autorizar el descuento"
        description="Necesitás la autorización de alguien con un tope mayor."
        action="bookings.discount.set"
        payload={{ code, discount: approving }}
        onApproved={(token) => (approving ? apply(approving, token) : undefined)}
        onCancel={() => setApproving(null)}
      />
    </>
  );
}
