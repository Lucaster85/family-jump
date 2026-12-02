"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { ORGANIZATION_KINDS, ORGANIZATION_KIND_LABELS } from "@/core/customers/options";
import {
  BottomSheet,
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  ConfirmDialog,
  LookupSelect,
  SearchBar,
  Select,
  TextField,
  icons,
  useToast,
  type LookupItem,
} from "@/ui";
import { searchCustomersAction } from "../actions/customer-actions";
import {
  archiveOrganizationAction,
  createOrganizationAction,
  updateOrganizationAction,
} from "../actions/organization-actions";

export interface OrganizationListItem {
  id: string;
  name: string;
  kind: string;
  contactName: string | null;
  contactPhone: string | null;
}

export interface OrganizationFormValue {
  name: string;
  kind: (typeof ORGANIZATION_KINDS)[number];
  taxId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  responsibleCustomerId: string | null;
  responsibleLabel: string;
  notes: string;
}

export const EMPTY_ORGANIZATION: OrganizationFormValue = {
  name: "",
  kind: "school",
  taxId: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  responsibleCustomerId: null,
  responsibleLabel: "",
  notes: "",
};

const kindLabel = (kind: string) =>
  ORGANIZATION_KIND_LABELS[kind as keyof typeof ORGANIZATION_KIND_LABELS] ?? kind;

/** Busca clientes para elegir al responsable (búsqueda propia: los clientes no salen de un lookup). */
async function searchCustomers(query: string, limit: number): Promise<LookupItem[] | null> {
  const result = await searchCustomersAction({ query, limit });
  return result.ok ? result.data : null;
}

function OrganizationFields({
  id,
  value,
  onChange,
  errors,
}: {
  id: string;
  value: OrganizationFormValue;
  onChange: (patch: Partial<OrganizationFormValue>) => void;
  errors?: Record<string, string[] | undefined>;
}) {
  const error = (name: string) => errors?.[`organization.${name}`]?.[0];
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${id}-name`}
        label="Nombre"
        maxLength={150}
        required
        value={value.name}
        error={error("name")}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <Select
        id={`${id}-kind`}
        label="Tipo"
        value={value.kind}
        options={ORGANIZATION_KINDS.map((kind) => ({ value: kind, label: kindLabel(kind) }))}
        onChange={(event) =>
          onChange({ kind: event.target.value as OrganizationFormValue["kind"] })
        }
      />
      <LookupSelect
        id={`${id}-responsible`}
        label="Responsable"
        placeholder="Elegí un cliente"
        hint="Quien firma y responde por el grupo. Tiene que estar cargado como cliente."
        search={searchCustomers}
        value={value.responsibleCustomerId}
        initialLabel={value.responsibleLabel}
        onChange={(customerId, item) =>
          onChange({ responsibleCustomerId: customerId, responsibleLabel: item?.name ?? "" })
        }
      />
      <TextField
        id={`${id}-contact`}
        label="Persona de contacto"
        maxLength={150}
        value={value.contactName}
        onChange={(event) => onChange({ contactName: event.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id={`${id}-phone`}
          label="Teléfono de contacto"
          type="tel"
          maxLength={40}
          value={value.contactPhone}
          onChange={(event) => onChange({ contactPhone: event.target.value })}
        />
        <TextField
          id={`${id}-email`}
          label="Email de contacto"
          type="email"
          maxLength={190}
          value={value.contactEmail}
          error={error("contactEmail")}
          onChange={(event) => onChange({ contactEmail: event.target.value })}
        />
      </div>
      <TextField
        id={`${id}-cuit`}
        label="CUIT"
        inputMode="numeric"
        maxLength={13}
        value={value.taxId}
        error={error("taxId")}
        onChange={(event) => onChange({ taxId: event.target.value })}
        hint="Opcional. Para facturar, cargá los datos de facturación."
      />
    </div>
  );
}

function payload(value: OrganizationFormValue) {
  return {
    name: value.name,
    kind: value.kind,
    taxId: value.taxId,
    contactName: value.contactName,
    contactEmail: value.contactEmail,
    contactPhone: value.contactPhone,
    responsibleCustomerId: value.responsibleCustomerId,
    notes: value.notes,
  };
}

/** Lista de instituciones con buscador y "Nueva institución". */
export function OrganizationsManager({
  items,
  canEdit,
}: {
  items: OrganizationListItem[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [query, setQuery] = React.useState("");
  const [form, setForm] = React.useState<OrganizationFormValue | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>();
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);

  const normalized = query.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const visible = normalized
    ? items.filter((item) =>
        item.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(normalized),
      )
    : items;

  async function create() {
    if (!form || pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await createOrganizationAction({ organization: payload(form) });
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    toast.show("Institución cargada", "success");
    router.push(`/admin/clientes/instituciones/${result.data.id}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBar
          className="flex-1"
          value={query}
          onChange={setQuery}
          placeholder="Buscar por nombre"
        />
        {canEdit ? (
          <Button
            onClick={() => {
              setErrors(undefined);
              setMessage(undefined);
              setForm({ ...EMPTY_ORGANIZATION });
            }}
          >
            <icons.Plus className="size-5" aria-hidden /> Nueva institución
          </Button>
        ) : null}
      </div>
      <CardList
        items={visible}
        getKey={(item) => item.id}
        empty={
          normalized
            ? { title: "No hay instituciones con ese nombre" }
            : {
                title: "Todavía no hay instituciones",
                description: "Escuelas, empresas o grupos que vienen en contingente.",
              }
        }
        renderItem={(item) => (
          <Link href={`/admin/clientes/instituciones/${item.id}`} className="block">
            <Card className="flex flex-col gap-1 hover:bg-muted">
              <CardTitle>{item.name}</CardTitle>
              <CardText className="text-sm">
                {[kindLabel(item.kind), item.contactName, item.contactPhone]
                  .filter(Boolean)
                  .join(" · ")}
              </CardText>
            </Card>
          </Link>
        )}
      />
      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title="Nueva institución"
        footer={
          <Button disabled={pending} onClick={() => void create()}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-3">
            <OrganizationFields
              id={`${uid}-new`}
              value={form}
              errors={errors}
              onChange={(patch) =>
                setForm((current) => (current ? { ...current, ...patch } : current))
              }
            />
            {message ? (
              <p role="alert" className="text-base font-medium text-danger">
                {message}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}

/** Datos de una institución, con "Editar" y "Archivar". */
export function OrganizationSummary({
  id,
  value,
  canEdit,
}: {
  id: string;
  value: OrganizationFormValue;
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [form, setForm] = React.useState<OrganizationFormValue | null>(null);
  const [archiving, setArchiving] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>();
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);

  async function save() {
    if (!form || pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await updateOrganizationAction({ id, organization: payload(form) });
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    toast.show("Datos guardados", "success");
    setForm(null);
    router.refresh();
  }

  async function archive() {
    setPending(true);
    const result = await archiveOrganizationAction({ id });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      setArchiving(false);
      return;
    }
    toast.show("Institución archivada", "success");
    router.push("/admin/clientes/instituciones");
  }

  return (
    <Card className="flex flex-col gap-2">
      <CardText>
        {kindLabel(value.kind)}
        {value.taxId ? ` · CUIT ${value.taxId}` : ""}
      </CardText>
      <CardText>Responsable: {value.responsibleLabel || "sin elegir"}</CardText>
      {value.contactName || value.contactPhone || value.contactEmail ? (
        <CardText className="text-sm">
          Contacto:{" "}
          {[value.contactName, value.contactPhone, value.contactEmail].filter(Boolean).join(" · ")}
        </CardText>
      ) : null}
      {message && !form ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setErrors(undefined);
              setMessage(undefined);
              setForm({ ...value });
            }}
          >
            Editar
          </Button>
          <Button variant="ghost" onClick={() => setArchiving(true)}>
            Archivar
          </Button>
        </div>
      ) : null}
      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title="Editar institución"
        footer={
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-3">
            <OrganizationFields
              id={`${uid}-edit`}
              value={form}
              errors={errors}
              onChange={(patch) =>
                setForm((current) => (current ? { ...current, ...patch } : current))
              }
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
        open={archiving}
        title="Archivar la institución"
        message="Deja de aparecer en la lista y en los selectores. Sus datos no se borran."
        confirmLabel="Archivar"
        pending={pending}
        onCancel={() => setArchiving(false)}
        onConfirm={() => void archive()}
      />
    </Card>
  );
}
