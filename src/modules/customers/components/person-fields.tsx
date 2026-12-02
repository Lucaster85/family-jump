"use client";

import * as React from "react";
import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS } from "@/core/customers/normalize";
import { CHILD_RELATIONSHIPS, RELATIONSHIP_LABELS } from "@/core/customers/schemas";
import { DateField, Select, TextField } from "@/ui";

/**
 * Campos de los formularios de clientes y participantes. Los usan el sistema interno (recepción) y
 * el portal del cliente, para que los dos pidan lo mismo y de la misma forma.
 */

export interface CustomerFormValue {
  firstName: string;
  lastName: string;
  documentType: (typeof DOCUMENT_TYPES)[number];
  documentNumber: string;
  phone: string;
  email: string;
  birthDate: string;
  notes: string;
}

export const EMPTY_CUSTOMER: CustomerFormValue = {
  firstName: "",
  lastName: "",
  documentType: "dni",
  documentNumber: "",
  phone: "",
  email: "",
  birthDate: "",
  notes: "",
};

export interface ParticipantFormValue {
  firstName: string;
  lastName: string;
  birthDate: string;
  documentType: (typeof DOCUMENT_TYPES)[number];
  documentNumber: string;
  notes: string;
  relationship: (typeof CHILD_RELATIONSHIPS)[number];
}

export const emptyParticipant = (lastName = ""): ParticipantFormValue => ({
  firstName: "",
  lastName,
  birthDate: "",
  documentType: "dni",
  documentNumber: "",
  notes: "",
  relationship: "parent",
});

/** Errores de una acción, por campo ("customer.firstName" → "firstName" con el prefijo dado). */
export type FieldErrors = Record<string, string[] | undefined>;

export function errorsUnder(errors: FieldErrors | undefined, prefix: string) {
  return (name: string) => errors?.[prefix ? `${prefix}.${name}` : name]?.[0];
}

const DOCUMENT_OPTIONS = DOCUMENT_TYPES.map((value) => ({
  value,
  label: DOCUMENT_TYPE_LABELS[value],
}));

export const RELATIONSHIP_OPTIONS = CHILD_RELATIONSHIPS.map((value) => ({
  value,
  label: RELATIONSHIP_LABELS[value],
}));

function DocumentRow({
  id,
  type,
  number,
  onChange,
  error,
  onBlur,
}: {
  id: string;
  type: CustomerFormValue["documentType"];
  number: string;
  onChange: (patch: {
    documentType?: CustomerFormValue["documentType"];
    documentNumber?: string;
  }) => void;
  error?: string;
  onBlur?: () => void;
}) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2">
      <Select
        id={`${id}-doc-type`}
        label="Tipo"
        value={type}
        options={DOCUMENT_OPTIONS}
        onChange={(event) =>
          onChange({ documentType: event.target.value as CustomerFormValue["documentType"] })
        }
      />
      <TextField
        id={`${id}-doc`}
        label="Documento"
        inputMode={type === "dni" ? "numeric" : "text"}
        autoComplete="off"
        maxLength={30}
        value={number}
        error={error}
        onBlur={onBlur}
        onChange={(event) => onChange({ documentNumber: event.target.value })}
      />
    </div>
  );
}

/** Datos del adulto responsable. `onIdentityBlur` avisa al salir de documento, teléfono o email. */
export function CustomerFields({
  id,
  value,
  onChange,
  errors,
  onIdentityBlur,
  emailReadOnly,
  showNotes = true,
  requireDocumentAndPhone,
}: {
  id: string;
  value: CustomerFormValue;
  onChange: (patch: Partial<CustomerFormValue>) => void;
  errors?: (name: string) => string | undefined;
  onIdentityBlur?: () => void;
  /** En el portal el email es el de la cuenta: se muestra pero no se edita. */
  emailReadOnly?: boolean;
  showNotes?: boolean;
  /** En el portal se piden documento y teléfono. */
  requireDocumentAndPhone?: boolean;
}) {
  const [notesOpen, setNotesOpen] = React.useState(Boolean(value.notes));
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={`${id}-first`}
          label="Nombre"
          autoComplete="given-name"
          maxLength={80}
          required
          value={value.firstName}
          error={errors?.("firstName")}
          onChange={(event) => onChange({ firstName: event.target.value })}
        />
        <TextField
          id={`${id}-last`}
          label="Apellido"
          autoComplete="family-name"
          maxLength={80}
          required
          value={value.lastName}
          error={errors?.("lastName")}
          onChange={(event) => onChange({ lastName: event.target.value })}
        />
      </div>
      <DocumentRow
        id={id}
        type={value.documentType}
        number={value.documentNumber}
        error={errors?.("documentNumber")}
        onBlur={onIdentityBlur}
        onChange={onChange}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={`${id}-phone`}
          label="Teléfono"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={40}
          required={requireDocumentAndPhone}
          value={value.phone}
          error={errors?.("phone")}
          onBlur={onIdentityBlur}
          onChange={(event) => onChange({ phone: event.target.value })}
          hint={requireDocumentAndPhone ? undefined : "Con la característica: 11 2345 6789"}
        />
        <TextField
          id={`${id}-email`}
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={190}
          readOnly={emailReadOnly}
          value={value.email}
          error={errors?.("email")}
          onBlur={onIdentityBlur}
          onChange={(event) => onChange({ email: event.target.value })}
        />
      </div>
      <DateField
        id={`${id}-birth`}
        label="Fecha de nacimiento"
        value={value.birthDate}
        error={errors?.("birthDate")}
        onChange={(event) => onChange({ birthDate: event.target.value })}
        hint="Opcional, salvo que también salte."
      />
      {showNotes ? (
        notesOpen ? (
          <TextField
            id={`${id}-notes`}
            label="Notas para el ingreso"
            maxLength={2000}
            value={value.notes}
            error={errors?.("notes")}
            onChange={(event) => onChange({ notes: event.target.value })}
            hint="Alergias, cuidados. Solo las ve recepción en la ficha."
          />
        ) : (
          <button
            type="button"
            className="min-h-11 self-start text-base font-medium text-brand"
            onClick={() => setNotesOpen(true)}
          >
            Agregar notas para el ingreso
          </button>
        )
      ) : null}
    </div>
  );
}

/** Datos de un chico (o de cualquier participante): la fecha de nacimiento es obligatoria. */
export function ParticipantFields({
  id,
  value,
  onChange,
  errors,
  showRelationship = true,
}: {
  id: string;
  value: ParticipantFormValue;
  onChange: (patch: Partial<ParticipantFormValue>) => void;
  errors?: (name: string) => string | undefined;
  showRelationship?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={`${id}-first`}
          label="Nombre"
          maxLength={80}
          required
          value={value.firstName}
          error={errors?.("participant.firstName") ?? errors?.("firstName")}
          onChange={(event) => onChange({ firstName: event.target.value })}
        />
        <TextField
          id={`${id}-last`}
          label="Apellido"
          maxLength={80}
          required
          value={value.lastName}
          error={errors?.("participant.lastName") ?? errors?.("lastName")}
          onChange={(event) => onChange({ lastName: event.target.value })}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField
          id={`${id}-birth`}
          label="Fecha de nacimiento"
          required
          value={value.birthDate}
          error={errors?.("participant.birthDate") ?? errors?.("birthDate")}
          onChange={(event) => onChange({ birthDate: event.target.value })}
        />
        {showRelationship ? (
          <Select
            id={`${id}-rel`}
            label="Relación"
            value={value.relationship}
            options={RELATIONSHIP_OPTIONS}
            onChange={(event) =>
              onChange({ relationship: event.target.value as ParticipantFormValue["relationship"] })
            }
          />
        ) : null}
      </div>
      <TextField
        id={`${id}-notes`}
        label="Algo que tengamos que saber"
        maxLength={2000}
        value={value.notes}
        error={errors?.("participant.notes") ?? errors?.("notes")}
        onChange={(event) => onChange({ notes: event.target.value })}
        hint="Opcional: alergias, cuidados."
      />
    </div>
  );
}

/** Lo que se manda a una acción a partir del formulario de un participante. */
export function participantPayload(value: ParticipantFormValue) {
  return {
    firstName: value.firstName,
    lastName: value.lastName,
    birthDate: value.birthDate,
    documentType: value.documentType,
    documentNumber: value.documentNumber,
    notes: value.notes,
  };
}
