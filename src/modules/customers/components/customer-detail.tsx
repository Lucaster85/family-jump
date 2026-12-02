"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { RELATIONSHIP_LABELS, type Relationship } from "@/core/customers/schemas";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  LookupSelect,
  Select,
  StatusBadge,
  SwitchField,
  icons,
  useToast,
  type LookupItem,
} from "@/ui";
import {
  addParticipantAction,
  linkExistingParticipantAction,
  searchParticipantsAction,
  setSelfJumperAction,
  unlinkParticipantAction,
  updateCustomerAction,
  updateParticipantAction,
} from "../actions/customer-actions";

type ChildPayload = {
  participant: ReturnType<typeof participantPayload>;
  relationship: ParticipantFormValue["relationship"];
};

/**
 * Operaciones sobre la familia. El sistema interno y el portal del cliente usan el mismo componente
 * con sus propias acciones (cada una con su permiso o su control de pertenencia).
 */
export interface FamilyApi {
  setSelf(jumps: boolean): Promise<Result>;
  add(child: ChildPayload): Promise<Result>;
  update(
    participantId: string,
    participant: ReturnType<typeof participantPayload>,
    relationship?: ParticipantFormValue["relationship"],
  ): Promise<Result>;
  unlink(participantId: string): Promise<Result>;
  /** Solo en el sistema interno: buscar y sumar a un chico que ya está en otra familia. */
  searchExisting?(query: string, limit: number): Promise<LookupItem[] | null>;
  linkExisting?(
    participantId: string,
    relationship: ParticipantFormValue["relationship"],
  ): Promise<Result>;
}
import {
  CustomerFields,
  ParticipantFields,
  RELATIONSHIP_OPTIONS,
  emptyParticipant,
  errorsUnder,
  participantPayload,
  type CustomerFormValue,
  type FieldErrors,
  type ParticipantFormValue,
} from "./person-fields";

export interface FamilyMemberView {
  participantId: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  age: number | null;
  relationship: Relationship;
  documentType: string | null;
  documentNumber: string | null;
  notes: string | null;
}

export interface CustomerView extends CustomerFormValue {
  id: string;
  hasAccount: boolean;
}

/** Estado de una persona de la familia que agrega otro paso (por ejemplo, la firma del consentimiento). */
export interface MemberBadge {
  text: string;
  tone: "success" | "warning" | "danger" | "info" | "neutral";
}

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };

function useRunner() {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>();
  const [message, setMessage] = React.useState<string>();
  async function run(task: () => Promise<Result>, done: string, after?: () => void) {
    if (pending) return false;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return false;
    }
    toast.show(done, "success");
    after?.();
    router.refresh();
    return true;
  }
  const reset = () => {
    setErrors(undefined);
    setMessage(undefined);
  };
  return { run, pending, errors, message, reset };
}

function ErrorText({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-base font-medium text-danger">
      {message}
    </p>
  ) : null;
}

const ageText = (age: number | null) =>
  age === null ? "Sin fecha de nacimiento" : age === 1 ? "1 año" : `${age} años`;

/** Datos del responsable, con "Editar datos". */
export function CustomerSummary({
  customer,
  canEdit = true,
}: {
  customer: CustomerView;
  /** Sin `customers.edit` la ficha se ve pero no se edita (la acción igual lo valida). */
  canEdit?: boolean;
}) {
  const uid = React.useId();
  const { run, pending, errors, message, reset } = useRunner();
  const [form, setForm] = React.useState<CustomerFormValue | null>(null);
  const contact = [customer.phone, customer.email].filter(Boolean).join(" · ");
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <CardText className="mr-auto">
          {customer.documentNumber ? `Documento ${customer.documentNumber}` : "Sin documento"}
        </CardText>
        {customer.hasAccount ? <StatusBadge tone="info">Tiene cuenta web</StatusBadge> : null}
      </div>
      {contact ? <CardText>{contact}</CardText> : null}
      {customer.notes ? (
        <div className="rounded-ui bg-amber-50 p-3">
          <p className="text-sm font-semibold text-amber-900">Notas para el ingreso</p>
          <p className="whitespace-pre-line text-base">{customer.notes}</p>
        </div>
      ) : null}
      {canEdit ? (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => {
            reset();
            setForm({ ...customer });
          }}
        >
          Editar datos
        </Button>
      ) : null}
      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title="Datos del responsable"
        footer={
          <Button
            disabled={pending}
            onClick={() =>
              form &&
              void run(
                () => updateCustomerAction({ id: customer.id, customer: form }),
                "Datos guardados",
                () => setForm(null),
              )
            }
          >
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-3">
            <CustomerFields
              id={`${uid}-edit`}
              value={form}
              onChange={(patch) =>
                setForm((current) => (current ? { ...current, ...patch } : current))
              }
              errors={errorsUnder(errors, "customer")}
            />
            <ErrorText message={message} />
          </div>
        ) : null}
      </BottomSheet>
    </Card>
  );
}

/** La familia: quién salta, con su edad, y las acciones sobre cada uno. */
export function FamilySection({
  api,
  selfLabel = "El responsable también salta",
  customerLastName,
  family,
  badges = {},
  canEdit = true,
}: {
  api: FamilyApi;
  selfLabel?: string;
  canEdit?: boolean;
  customerLastName: string;
  family: FamilyMemberView[];
  /** Estado extra por participante (lo suma el paso de consentimientos). */
  badges?: Record<string, MemberBadge>;
}) {
  const uid = React.useId();
  const { run, pending, errors, message, reset } = useRunner();
  const [editing, setEditing] = React.useState<{
    participantId: string | null;
    value: ParticipantFormValue;
    isSelf: boolean;
  } | null>(null);
  const [linking, setLinking] = React.useState(false);
  const [picked, setPicked] = React.useState<LookupItem | null>(null);
  const [relationship, setRelationship] =
    React.useState<ParticipantFormValue["relationship"]>("parent");
  const [removing, setRemoving] = React.useState<FamilyMemberView | null>(null);
  const self = family.find((member) => member.relationship === "self");

  async function searchParticipants(query: string, limit: number) {
    const items = (await api.searchExisting?.(query, limit)) ?? null;
    // Los que ya son de la familia no se ofrecen.
    return items?.filter((item) => !family.some((m) => m.participantId === item.id)) ?? null;
  }

  function saveEditing() {
    if (!editing) return;
    const participant = participantPayload(editing.value);
    if (editing.participantId)
      void run(
        () =>
          api.update(
            editing.participantId!,
            participant,
            editing.isSelf ? undefined : editing.value.relationship,
          ),
        "Datos guardados",
        () => setEditing(null),
      );
    else
      void run(
        () => api.add({ participant, relationship: editing.value.relationship }),
        "Chico agregado",
        () => setEditing(null),
      );
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="text-lg font-semibold">
        Familia
      </h2>
      <SwitchField
        id={`${uid}-self`}
        label={selfLabel}
        hint="Necesita su fecha de nacimiento en los datos."
        checked={Boolean(self)}
        disabled={pending || !canEdit}
        onCheckedChange={(jumps) =>
          void run(
            () => api.setSelf(jumps),
            jumps ? "Se sumó como participante" : "Ya no figura como participante",
          )
        }
      />
      <ErrorText message={!editing && !linking && !removing ? message : undefined} />
      {family.length === 0 ? (
        <EmptyState
          title="Todavía no hay chicos cargados"
          description="Agregá a los chicos que vienen a saltar con este responsable."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {family.map((member) => (
            <li key={member.participantId}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="mr-auto">
                    {member.firstName} {member.lastName}
                  </CardTitle>
                  {badges[member.participantId] ? (
                    <StatusBadge tone={badges[member.participantId].tone}>
                      {badges[member.participantId].text}
                    </StatusBadge>
                  ) : null}
                </div>
                <CardText>
                  {ageText(member.age)} ·{" "}
                  {member.relationship === "self"
                    ? "El responsable"
                    : RELATIONSHIP_LABELS[member.relationship]}
                </CardText>
                {member.notes ? (
                  <p className="rounded-ui bg-amber-50 p-2 text-base">
                    <span className="font-semibold text-amber-900">Para el ingreso: </span>
                    {member.notes}
                  </p>
                ) : null}
                {canEdit ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        reset();
                        setEditing({
                          participantId: member.participantId,
                          isSelf: member.relationship === "self",
                          value: {
                            firstName: member.firstName,
                            lastName: member.lastName,
                            birthDate: member.birthDate ?? "",
                            documentType: (member.documentType ??
                              "dni") as ParticipantFormValue["documentType"],
                            documentNumber: member.documentNumber ?? "",
                            notes: member.notes ?? "",
                            relationship:
                              member.relationship === "self" ? "parent" : member.relationship,
                          },
                        });
                      }}
                    >
                      Editar
                    </Button>
                    {member.relationship !== "self" ? (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          reset();
                          setRemoving(member);
                        }}
                      >
                        Quitar de la familia
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              reset();
              setEditing({
                participantId: null,
                isSelf: false,
                value: emptyParticipant(customerLastName),
              });
            }}
          >
            <icons.Plus className="size-5" aria-hidden /> Agregar un chico
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              reset();
              setPicked(null);
              setRelationship("parent");
              setLinking(true);
            }}
          >
            Sumar un chico ya cargado
          </Button>
        </div>
      ) : null}

      <BottomSheet
        open={editing !== null}
        onOpenChange={(open) => !open && !pending && setEditing(null)}
        title={editing?.participantId ? "Editar datos" : "Agregar un chico"}
        footer={
          <Button disabled={pending} onClick={saveEditing}>
            Guardar
          </Button>
        }
      >
        {editing ? (
          <div className="flex flex-col gap-3">
            <ParticipantFields
              id={`${uid}-participant`}
              value={editing.value}
              showRelationship={!editing.isSelf}
              onChange={(patch) =>
                setEditing((current) =>
                  current ? { ...current, value: { ...current.value, ...patch } } : current,
                )
              }
              errors={errorsUnder(
                errors,
                editing.participantId ? "participant" : "child.participant",
              )}
            />
            {editing.isSelf ? (
              <CardText className="text-sm">
                Es el mismo responsable: sus datos se cambian también desde &quot;Editar
                datos&quot;.
              </CardText>
            ) : null}
            <ErrorText message={message} />
          </div>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={linking}
        onOpenChange={(open) => !open && !pending && setLinking(false)}
        title="Sumar un chico ya cargado"
        description="Para un chico que ya está en la familia de otro responsable (por ejemplo, la mamá y el papá)."
        footer={
          <Button
            disabled={pending || !picked}
            onClick={() =>
              picked &&
              void run(
                () => api.linkExisting!(picked.id, relationship),
                "Chico sumado a la familia",
                () => setLinking(false),
              )
            }
          >
            Sumar
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <LookupSelect
            id={`${uid}-pick`}
            label="Chico"
            placeholder="Buscalo por nombre"
            search={searchParticipants}
            value={picked?.id ?? null}
            onChange={(_, item) => setPicked(item)}
          />
          <Select
            id={`${uid}-pick-rel`}
            label="Relación"
            value={relationship}
            options={RELATIONSHIP_OPTIONS}
            onChange={(event) =>
              setRelationship(event.target.value as ParticipantFormValue["relationship"])
            }
          />
          <ErrorText message={message} />
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        title="Quitar de la familia"
        message={
          removing
            ? `${removing.firstName} deja de figurar en esta familia. Si no tiene otro responsable, queda archivado (no se borra).`
            : ""
        }
        confirmLabel="Quitar"
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          void run(
            () => api.unlink(removing.participantId),
            "Quitado de la familia",
            () => setRemoving(null),
          )
        }
      >
        <ErrorText message={message} />
      </ConfirmDialog>
    </section>
  );
}

/** La familia en el sistema interno: con las acciones de recepción (`customers.edit`). */
export function AdminFamilySection({
  customerId,
  ...props
}: Omit<React.ComponentProps<typeof FamilySection>, "api"> & { customerId: string }) {
  const api = React.useMemo<FamilyApi>(
    () => ({
      setSelf: (jumps) => setSelfJumperAction({ customerId, jumps }),
      add: (child) => addParticipantAction({ customerId, child }),
      update: (participantId, participant, relationship) =>
        updateParticipantAction({ customerId, participantId, participant, relationship }),
      unlink: (participantId) => unlinkParticipantAction({ customerId, participantId }),
      searchExisting: async (query, limit) => {
        const result = await searchParticipantsAction({ query, limit });
        return result.ok ? result.data : null;
      },
      linkExisting: (participantId, relationship) =>
        linkExistingParticipantAction({ customerId, participantId, relationship }),
    }),
    [customerId],
  );
  return <FamilySection api={api} {...props} />;
}
