"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { formatCuit } from "@/core/customers/cuit";
import { VAT_CONDITIONS, VAT_CONDITION_LABELS, type VatCondition } from "@/core/customers/options";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  ConfirmDialog,
  EmptyState,
  Select,
  StatusBadge,
  TextField,
  icons,
  useToast,
} from "@/ui";
import {
  archiveBillingProfileAction,
  saveBillingProfileAction,
  setDefaultBillingProfileAction,
} from "../actions/organization-actions";

export interface BillingProfileView {
  id: string;
  taxId: string;
  legalName: string;
  vatCondition: string;
  fiscalAddress: string;
  isDefault: boolean;
}

type Owner = { customerId: string } | { organizationId: string };
type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };

interface ProfilePayload {
  taxId: string;
  legalName: string;
  vatCondition: VatCondition;
  fiscalAddress: string;
  isDefault: boolean;
}

/**
 * Operaciones sobre los datos de facturación. El sistema interno usa las de `customers.edit` (con el
 * dueño); el portal, las suyas (solo los de la ficha de la sesión).
 */
export interface BillingApi {
  save(id: string | undefined, profile: ProfilePayload): Promise<Result>;
  setDefault?(id: string): Promise<Result>;
  archive(id: string): Promise<Result>;
}

function adminBillingApi(owner: Owner): BillingApi {
  return {
    save: (id, profile) => saveBillingProfileAction({ owner, id, profile }),
    setDefault: (id) => setDefaultBillingProfileAction({ owner, id }),
    archive: (id) => archiveBillingProfileAction({ owner, id }),
  };
}

interface Form {
  id?: string;
  taxId: string;
  legalName: string;
  vatCondition: VatCondition;
  fiscalAddress: string;
  isDefault: boolean;
}

const EMPTY: Form = {
  taxId: "",
  legalName: "",
  vatCondition: "registered",
  fiscalAddress: "",
  isDefault: false,
};

/**
 * Datos para facturar (factura A o B con datos) de un cliente o de una institución: hasta cinco, uno
 * por defecto. Lo usan la ficha del cliente y la de la institución.
 */
export function BillingSection({
  owner,
  api: customApi,
  profiles,
  canEdit,
}: {
  /** En el sistema interno: de quién son (se usan las acciones del personal). */
  owner?: Owner;
  /** En el portal: las acciones propias del cliente. */
  api?: BillingApi;
  profiles: BillingProfileView[];
  canEdit: boolean;
}) {
  // El dueño se compara por valor: el objeto llega nuevo en cada render del servidor.
  const ownerKey = JSON.stringify(owner ?? null);
  const api = React.useMemo(
    () => customApi ?? adminBillingApi(JSON.parse(ownerKey) as Owner),
    [customApi, ownerKey],
  );

  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [form, setForm] = React.useState<Form | null>(null);
  const [removing, setRemoving] = React.useState<BillingProfileView | null>(null);
  const [pending, setPending] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>();
  const [message, setMessage] = React.useState<string>();

  async function run(task: () => Promise<Result>, done: string, after?: () => void) {
    if (pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    toast.show(done, "success");
    after?.();
    router.refresh();
  }

  const set = (patch: Partial<Form>) =>
    setForm((current) => (current ? { ...current, ...patch } : current));
  const fieldError = (name: string) => errors?.[`profile.${name}`]?.[0];

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="text-lg font-semibold">
        Facturación
      </h2>
      {profiles.length === 0 ? (
        <EmptyState
          title="Sin datos para factura"
          description="Si pide factura A (o B con sus datos), cargá su CUIT y razón social."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {profiles.map((profile) => (
            <li key={profile.id}>
              <Card className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="mr-auto">{profile.legalName}</CardTitle>
                  {profile.isDefault ? <StatusBadge tone="success">Por defecto</StatusBadge> : null}
                </div>
                <CardText>
                  CUIT {formatCuit(profile.taxId)} ·{" "}
                  {VAT_CONDITION_LABELS[profile.vatCondition as VatCondition] ??
                    profile.vatCondition}
                </CardText>
                <CardText className="text-sm">{profile.fiscalAddress}</CardText>
                {canEdit ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setErrors(undefined);
                        setMessage(undefined);
                        setForm({
                          id: profile.id,
                          taxId: formatCuit(profile.taxId),
                          legalName: profile.legalName,
                          vatCondition: profile.vatCondition as VatCondition,
                          fiscalAddress: profile.fiscalAddress,
                          isDefault: profile.isDefault,
                        });
                      }}
                    >
                      Editar
                    </Button>
                    {!profile.isDefault && api.setDefault ? (
                      <Button
                        variant="ghost"
                        disabled={pending}
                        onClick={() =>
                          void run(() => api.setDefault!(profile.id), "Ahora es el de por defecto")
                        }
                      >
                        Usar por defecto
                      </Button>
                    ) : null}
                    <Button variant="ghost" onClick={() => setRemoving(profile)}>
                      Quitar
                    </Button>
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {message && !form && !removing ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      {canEdit && profiles.length < 5 ? (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => {
            setErrors(undefined);
            setMessage(undefined);
            setForm({ ...EMPTY });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Agregar datos para factura A
        </Button>
      ) : null}

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title="Datos para facturar"
        footer={
          <Button
            disabled={pending}
            onClick={() =>
              form &&
              void run(
                () =>
                  api.save(form.id, {
                    taxId: form.taxId,
                    legalName: form.legalName,
                    vatCondition: form.vatCondition,
                    fiscalAddress: form.fiscalAddress,
                    isDefault: form.isDefault,
                  }),
                "Datos de facturación guardados",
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
            <TextField
              id={`${uid}-cuit`}
              label="CUIT"
              inputMode="numeric"
              placeholder="20-12345678-6"
              maxLength={13}
              value={form.taxId}
              error={fieldError("taxId")}
              onChange={(event) => set({ taxId: event.target.value })}
            />
            <TextField
              id={`${uid}-name`}
              label="Razón social"
              maxLength={150}
              value={form.legalName}
              error={fieldError("legalName")}
              onChange={(event) => set({ legalName: event.target.value })}
            />
            <Select
              id={`${uid}-vat`}
              label="Condición frente al IVA"
              value={form.vatCondition}
              options={VAT_CONDITIONS.map((value) => ({
                value,
                label: VAT_CONDITION_LABELS[value],
              }))}
              onChange={(event) => set({ vatCondition: event.target.value as VatCondition })}
            />
            <TextField
              id={`${uid}-address`}
              label="Domicilio fiscal"
              maxLength={250}
              value={form.fiscalAddress}
              error={fieldError("fiscalAddress")}
              onChange={(event) => set({ fiscalAddress: event.target.value })}
            />
            <CheckboxField
              id={`${uid}-default`}
              label="Usar por defecto"
              checked={form.isDefault}
              onCheckedChange={(isDefault) => set({ isDefault })}
            />
            {message ? (
              <p role="alert" className="text-base font-medium text-danger">
                {message}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        title="Quitar datos de facturación"
        message={removing ? `Se quitan los datos de ${removing.legalName}.` : ""}
        confirmLabel="Quitar"
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          void run(
            () => api.archive(removing.id),
            "Datos quitados",
            () => setRemoving(null),
          )
        }
      />
    </section>
  );
}
