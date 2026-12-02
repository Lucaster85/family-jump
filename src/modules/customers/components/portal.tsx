"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, CheckboxField, SwitchField, TextField, useToast } from "@/ui";
import {
  acceptMyLegalTextsAction,
  addMyParticipantAction,
  claimByEmailAction,
  requestLinkByDocumentAction,
  verifyLinkCodeAction,
  archiveMyBillingProfileAction,
  completeProfileAction,
  saveMyBillingProfileAction,
  setMyMarketingChoiceAction,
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
  marketingTexts,
}: {
  initial: { firstName: string; lastName: string; email: string };
  legal: LegalLink[];
  /** El texto exacto de cada casilla de comunicaciones (con el nombre del negocio). */
  marketingTexts: { email: string; whatsapp: string };
}) {
  const router = useRouter();
  const uid = React.useId();
  const [value, setValue] = React.useState<CustomerFormValue>({
    ...EMPTY_CUSTOMER,
    ...initial,
  });
  const [selfJumper, setSelfJumper] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [marketing, setMarketing] = React.useState({ email: false, whatsapp: false });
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
      { customer: value, selfJumper, acceptLegal: accepted, marketing },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    // Después de completar, la pantalla de "¿ya eras cliente?" (siempre la misma).
    router.push(result.data.created ? "/cuenta/vincular" : "/cuenta");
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
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-base font-semibold">Novedades y promociones</legend>
        <CheckboxField
          id={`${uid}-mk-email`}
          label={marketingTexts.email}
          checked={marketing.email}
          onCheckedChange={(email) => setMarketing((current) => ({ ...current, email }))}
        />
        <CheckboxField
          id={`${uid}-mk-wa`}
          label={marketingTexts.whatsapp}
          checked={marketing.whatsapp}
          onCheckedChange={(whatsapp) => setMarketing((current) => ({ ...current, whatsapp }))}
        />
      </fieldset>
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

/** Comunicaciones: prender o apagar cada canal. Cada cambio queda registrado. */
export function MyMarketing({
  choices,
  texts,
}: {
  choices: { email: boolean; whatsapp: boolean };
  texts: { email: string; whatsapp: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [pending, setPending] = React.useState(false);
  async function change(channel: "email" | "whatsapp", optIn: boolean) {
    setPending(true);
    const result = await setMyMarketingChoiceAction({ channel, optIn });
    setPending(false);
    if (!result.ok) {
      toast.show(result.message, "error");
      return;
    }
    toast.show(optIn ? "Listo, te vamos a escribir" : "Listo, no te escribimos más", "success");
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-3">
      <SwitchField
        id={`${uid}-email`}
        label={texts.email}
        checked={choices.email}
        disabled={pending}
        onCheckedChange={(optIn) => void change("email", optIn)}
      />
      <SwitchField
        id={`${uid}-wa`}
        label={texts.whatsapp}
        checked={choices.whatsapp}
        disabled={pending}
        onCheckedChange={(optIn) => void change("whatsapp", optIn)}
      />
    </div>
  );
}

/** "Actualizamos…": aceptar los textos nuevos antes de seguir. */
export function AcceptLegal({ items }: { items: (LegalLink & { versionId: string })[] }) {
  const router = useRouter();
  const uid = React.useId();
  const [accepted, setAccepted] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [message, setMessage] = React.useState<string>();
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  async function accept() {
    setPending(true);
    setMessage(undefined);
    const result = await acceptMyLegalTextsAction(
      { versionIds: items.map((item) => item.versionId) },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.push("/cuenta");
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.versionId}>
            <Link href={item.href} target="_blank" className="font-medium text-brand underline">
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
      <CheckboxField
        id={`${uid}-accept`}
        label="Los leí y los acepto"
        checked={accepted}
        onCheckedChange={setAccepted}
      />
      {message ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      <Button
        size="large"
        className="sm:self-start"
        disabled={!accepted || pending}
        onClick={() => void accept()}
      >
        Acepto
      </Button>
    </div>
  );
}

/** El email de la cuenta coincide con el de una ficha: "Encontramos tus datos". */
export function ClaimByEmailCard() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [message, setMessage] = React.useState<string>();
  async function claim() {
    setPending(true);
    const result = await claimByEmailAction({});
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.push("/cuenta");
    router.refresh();
  }
  return (
    <div
      className="flex flex-col gap-2 rounded-ui border border-blue-300 bg-blue-50 p-4"
      role="status"
    >
      <p className="text-lg font-semibold">Encontramos tus datos</p>
      <p className="text-base">
        Ya tenemos una ficha con tu email. Tocá el botón para traer tus datos y los de tu familia.
      </p>
      {message ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      <Button className="self-start" disabled={pending} onClick={() => void claim()}>
        Traer mis datos
      </Button>
    </div>
  );
}

/**
 * "¿Ya eras cliente?" (paso C9): el código que llegó al email de tus datos anteriores y, si hace falta,
 * probar con otro documento. Se ve siempre igual, haya o no datos con ese documento.
 */
export function LinkAccount({ documentHint }: { documentHint: string }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [code, setCode] = React.useState("");
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const [other, setOther] = React.useState(false);
  const [documentNumber, setDocumentNumber] = React.useState("");

  async function verify() {
    setPending(true);
    setMessage(undefined);
    const result = await verifyLinkCodeAction({ code });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (!result.data.linked) {
      setMessage(result.data.message);
      return;
    }
    toast.show("Listo, trajimos tus datos", "success");
    router.push("/cuenta");
    router.refresh();
  }

  async function tryDocument() {
    setPending(true);
    setMessage(undefined);
    const result = await requestLinkByDocumentAction({ documentType: "dni", documentNumber });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setOther(false);
    setDocumentNumber("");
    toast.show("Si tenemos datos con ese documento, te mandamos un código", "info");
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-base">
        Si ya tenías datos con nosotros con {documentHint}, te mandamos un código al email que
        figura en ellos. Escribilo acá para traer tus datos y los de tus chicos.
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void verify();
        }}
      >
        <TextField
          id={`${uid}-code`}
          label="Código"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
        />
        {message ? (
          <p role="alert" className="text-base font-medium text-danger">
            {message}
          </p>
        ) : null}
        <Button type="submit" disabled={pending || code.length !== 6} className="sm:self-start">
          Traer mis datos
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        ¿No te llegó o ya no usás ese email? En tu próxima visita, pedí en recepción que vinculen tu
        cuenta mostrando tu documento.
      </p>
      {other ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void tryDocument();
          }}
        >
          <TextField
            id={`${uid}-doc`}
            label="Otro documento"
            inputMode="numeric"
            maxLength={30}
            value={documentNumber}
            onChange={(event) => setDocumentNumber(event.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={pending || documentNumber.trim().length < 4}
            className="sm:self-start"
          >
            Probar con este documento
          </Button>
        </form>
      ) : (
        <button
          type="button"
          className="min-h-11 self-start text-base font-medium text-brand"
          onClick={() => setOther(true)}
        >
          ¿Tus datos están con otro documento?
        </button>
      )}
      <Link href="/cuenta" className="font-medium text-brand underline">
        Seguir a mi cuenta
      </Link>
    </div>
  );
}
