"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, SwitchField, icons, useToast } from "@/ui";
import { createCustomerAction, findPossibleDuplicatesAction } from "../actions/customer-actions";
import {
  CustomerFields,
  EMPTY_CUSTOMER,
  ParticipantFields,
  emptyParticipant,
  errorsUnder,
  participantPayload,
  type CustomerFormValue,
  type FieldErrors,
  type ParticipantFormValue,
} from "./person-fields";

interface Duplicate {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string | null;
  phone: string | null;
}

/**
 * Alta rápida en recepción (paso C1): un solo formulario con el responsable, "También salta" y sus
 * chicos. Al salir de documento, teléfono o email avisa si ya hay una ficha parecida, pero deja guardar.
 */
export function NewCustomerForm({
  onCreated,
}: {
  /**
   * Para cargarlo sin salir de otra pantalla (la carga rápida de una reserva, etapa 4): en vez de ir a la
   * ficha, avisa con el identificador y el nombre.
   */
  onCreated?: (customer: { id: string; name: string }) => void;
} = {}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [customer, setCustomer] = React.useState<CustomerFormValue>(EMPTY_CUSTOMER);
  const [selfJumper, setSelfJumper] = React.useState(false);
  const [children, setChildren] = React.useState<ParticipantFormValue[]>([]);
  const [duplicates, setDuplicates] = React.useState<Duplicate[]>([]);
  const [errors, setErrors] = React.useState<FieldErrors>();
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  // Una clave por formulario abierto: tocar "Guardar" dos veces carga una sola familia.
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());

  async function checkDuplicates() {
    const result = await findPossibleDuplicatesAction({
      documentNumber: customer.documentNumber || undefined,
      email: customer.email || undefined,
      phone: customer.phone || undefined,
    });
    if (result.ok) setDuplicates(result.data);
  }

  async function save() {
    if (pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await createCustomerAction(
      {
        customer,
        selfJumper,
        children: children.map((child) => ({
          participant: participantPayload(child),
          relationship: child.relationship,
        })),
      },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    toast.show("Cliente cargado", "success");
    if (onCreated)
      onCreated({ id: result.data.id, name: `${customer.firstName} ${customer.lastName}`.trim() });
    else router.push(`/admin/clientes/${result.data.id}`);
  }

  const setChild = (index: number, patch: Partial<ParticipantFormValue>) =>
    setChildren((list) => list.map((child, i) => (i === index ? { ...child, ...patch } : child)));

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {duplicates.length > 0 ? (
        <Card className="flex flex-col gap-2 border-amber-300 bg-amber-50" role="status">
          <CardTitle>¿Es esta persona?</CardTitle>
          <CardText className="text-sm">
            Ya hay una ficha con el mismo documento, teléfono o email. Si es la misma persona, abrí
            su ficha en vez de cargarla de nuevo.
          </CardText>
          <ul className="flex flex-col gap-2">
            {duplicates.map((duplicate) => (
              <li key={duplicate.id} className="flex flex-wrap items-center gap-2">
                <span className="mr-auto">
                  <strong>
                    {duplicate.firstName} {duplicate.lastName}
                  </strong>
                  <span className="block text-sm text-muted-foreground">
                    {[duplicate.documentNumber, duplicate.phone].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Link
                  className="min-h-11 content-center font-medium text-brand"
                  href={`/admin/clientes/${duplicate.id}`}
                >
                  Abrir su ficha
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section className="flex flex-col gap-3" aria-labelledby={`${uid}-resp`}>
        <h2 id={`${uid}-resp`} className="text-lg font-semibold">
          Responsable
        </h2>
        <CustomerFields
          id={`${uid}-customer`}
          value={customer}
          onChange={(patch) => setCustomer((current) => ({ ...current, ...patch }))}
          errors={errorsUnder(errors, "customer")}
          onIdentityBlur={() => void checkDuplicates()}
        />
        <SwitchField
          id={`${uid}-self`}
          label="También salta"
          hint="Se suma como participante con sus mismos datos (necesita la fecha de nacimiento)."
          checked={selfJumper}
          onCheckedChange={setSelfJumper}
        />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby={`${uid}-kids`}>
        <h2 id={`${uid}-kids`} className="text-lg font-semibold">
          Chicos
        </h2>
        {children.map((child, index) => (
          <Card key={index} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <CardTitle>Chico {index + 1}</CardTitle>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setChildren((list) => list.filter((_, i) => i !== index))}
              >
                Quitar
              </Button>
            </div>
            <ParticipantFields
              id={`${uid}-child-${index}`}
              value={child}
              onChange={(patch) => setChild(index, patch)}
              errors={errorsUnder(errors, `children.${index}`)}
            />
          </Card>
        ))}
        {children.length < 10 ? (
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => setChildren((list) => [...list, emptyParticipant(customer.lastName)])}
          >
            <icons.Plus className="size-5" aria-hidden />
            {children.length === 0 ? "Agregar un chico" : "Agregar otro chico"}
          </Button>
        ) : null}
      </section>

      {message ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="sm:self-start">
        Guardar
      </Button>
    </form>
  );
}
