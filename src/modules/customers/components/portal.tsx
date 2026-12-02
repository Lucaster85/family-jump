"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, CheckboxField, SwitchField, useToast } from "@/ui";
import {
  addMyParticipantAction,
  archiveMyBillingProfileAction,
  completeProfileAction,
  saveMyBillingProfileAction,
  setMySelfJumperAction,
  unlinkMyParticipantAction,
  updateMyParticipantAction,
  updateMyProfileAction,
} from "../actions/portal-actions";
import { BillingSection, type BillingApi, type BillingProfileView } from "./billing-section";
import { FamilySection, type FamilyApi, type FamilyMemberView } from "./customer-detail";
import {
  CustomerFields,
  EMPTY_CUSTOMER,
  errorsUnder,
  type CustomerFormValue,
  type FieldErrors,
} from "./person-fields";

export interface LegalLink {
  name: string;
  href: string;
}

/**
 * Primera entrada al portal: los datos que recepción necesita para encontrarte (documento y teléfono) y,
 * si están publicados, la aceptación de los términos y la privacidad.
 */
export function CompleteProfileForm({
  initial,
  legal,
  extra,
}: {
  initial: { firstName: string; lastName: string; email: string };
  legal: LegalLink[];
  /** Lo que agregan otros pasos al formulario (por ejemplo, las comunicaciones). */
  extra?: (state: { pending: boolean }) => React.ReactNode;
}) {
  const router = useRouter();
  const uid = React.useId();
  const [value, setValue] = React.useState<CustomerFormValue>({
    ...EMPTY_CUSTOMER,
    ...initial,
  });
  const [selfJumper, setSelfJumper] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>();
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());

  async function save() {
    if (pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await completeProfileAction(
      { customer: value, selfJumper, acceptLegal: accepted },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    router.push("/cuenta");
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <CustomerFields
        id={`${uid}-me`}
        value={value}
        onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
        errors={errorsUnder(errors, "customer")}
        emailReadOnly
        showNotes={false}
        requireDocumentAndPhone
      />
      <SwitchField
        id={`${uid}-self`}
        label="También salto"
        hint="Si vos también vas a saltar (necesita tu fecha de nacimiento)."
        checked={selfJumper}
        onCheckedChange={setSelfJumper}
      />
      {extra?.({ pending })}
      {legal.length > 0 ? (
        <div className="flex flex-col gap-1">
          <CheckboxField
            id={`${uid}-legal`}
            label={`Acepto ${legal.map((link) => `"${link.name}"`).join(" y ")}`}
            checked={accepted}
            onCheckedChange={setAccepted}
          />
          <p className="pl-9 text-sm text-muted-foreground">
            Leelos acá:{" "}
            {legal.map((link, index) => (
              <React.Fragment key={link.href}>
                {index > 0 ? " · " : ""}
                <Link href={link.href} target="_blank" className="font-medium text-brand underline">
                  {link.name}
                </Link>
              </React.Fragment>
            ))}
          </p>
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      <Button type="submit" size="large" disabled={pending || (legal.length > 0 && !accepted)}>
        Guardar y seguir
      </Button>
    </form>
  );
}

/** Mis datos: lo mismo que en la primera entrada, sin el email (es el de la cuenta). */
export function MyDataForm({ value: initial }: { value: CustomerFormValue }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [value, setValue] = React.useState(initial);
  const [errors, setErrors] = React.useState<FieldErrors>();
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);

  async function save() {
    if (pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await updateMyProfileAction({ customer: value });
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    toast.show("Datos guardados", "success");
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <CustomerFields
        id={`${uid}-me`}
        value={value}
        onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
        errors={errorsUnder(errors, "customer")}
        emailReadOnly
        showNotes={false}
        requireDocumentAndPhone
      />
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

const portalFamilyApi: FamilyApi = {
  setSelf: (jumps) => setMySelfJumperAction({ jumps }),
  add: (child) => addMyParticipantAction({ child }),
  update: (participantId, participant, relationship) =>
    updateMyParticipantAction({ participantId, participant, relationship }),
  unlink: (participantId) => unlinkMyParticipantAction({ participantId }),
};

/** Mi familia, con las acciones del portal (solo la familia de la sesión). */
export function PortalFamily({
  family,
  lastName,
  badges,
}: {
  family: FamilyMemberView[];
  lastName: string;
  badges?: React.ComponentProps<typeof FamilySection>["badges"];
}) {
  return (
    <FamilySection
      api={portalFamilyApi}
      selfLabel="También salto"
      customerLastName={lastName}
      family={family}
      badges={badges}
    />
  );
}

const portalBillingApi: BillingApi = {
  save: (id, profile) => saveMyBillingProfileAction({ id, profile }),
  archive: (id) => archiveMyBillingProfileAction({ id }),
};

/** Mis datos de facturación (para pedir factura A). */
export function PortalBilling({ profiles }: { profiles: BillingProfileView[] }) {
  return <BillingSection api={portalBillingApi} profiles={profiles} canEdit />;
}
