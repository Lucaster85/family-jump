"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  EmptyState,
  StatusBadge,
  TextField,
  useToast,
} from "@/ui";
import { saveLocationAction } from "../actions/schedule-actions";

export interface LocationRow {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  latitude: string | null;
  longitude: string | null;
  isActive: boolean;
}

const EMPTY = {
  name: "",
  address: "",
  phone: "",
  timezone: "America/Argentina/Buenos_Aires",
  latitude: "",
  longitude: "",
  isActive: true,
};

/** Lista de sedes con su alta y edición. */
export function LocationsManager({ locations }: { locations: LocationRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [editing, setEditing] = React.useState<LocationRow | "new" | null>(null);
  const [form, setForm] = React.useState(EMPTY);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  function open(target: LocationRow | "new") {
    setEditing(target);
    setError(undefined);
    setForm(
      target === "new"
        ? EMPTY
        : {
            name: target.name,
            address: target.address ?? "",
            phone: target.phone ?? "",
            timezone: target.timezone,
            latitude: target.latitude ?? "",
            longitude: target.longitude ?? "",
            isActive: target.isActive,
          },
    );
  }

  async function save() {
    if (pending) return;
    setPending(true);
    const result = await saveLocationAction({
      id: editing && editing !== "new" ? editing.id : undefined,
      ...form,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.show("Sede guardada", "success");
    setEditing(null);
    router.refresh();
  }

  const set = (key: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));

  return (
    <>
      <div className="flex flex-col gap-3">
        <Button className="self-start" onClick={() => open("new")}>
          Agregar sede
        </Button>
        {locations.length === 0 ? (
          <EmptyState
            title="Todavía no hay sedes"
            description="Agregá la primera para cargar sus horarios."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {locations.map((location) => (
              <li key={location.id}>
                <button type="button" className="w-full text-left" onClick={() => open(location)}>
                  <Card className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle>{location.name}</CardTitle>
                      <CardText className="truncate">
                        {location.address || "Sin dirección"}
                      </CardText>
                    </div>
                    <StatusBadge tone={location.isActive ? "success" : "neutral"}>
                      {location.isActive ? "Activa" : "Inactiva"}
                    </StatusBadge>
                  </Card>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <BottomSheet
        open={editing !== null}
        onOpenChange={(value) => !value && setEditing(null)}
        title={editing === "new" ? "Nueva sede" : "Editar sede"}
        footer={
          <Button onClick={save} disabled={pending || !form.name.trim()}>
            Guardar
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField
            id={`${uid}-name`}
            label="Nombre"
            required
            value={form.name}
            onChange={set("name")}
            error={error}
          />
          <TextField
            id={`${uid}-address`}
            label="Dirección"
            value={form.address}
            onChange={set("address")}
          />
          <TextField
            id={`${uid}-phone`}
            label="Teléfono"
            type="tel"
            value={form.phone}
            onChange={set("phone")}
          />
          <TextField
            id={`${uid}-tz`}
            label="Zona horaria"
            value={form.timezone}
            onChange={set("timezone")}
            hint="Por defecto, Buenos Aires"
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              id={`${uid}-lat`}
              label="Latitud"
              inputMode="decimal"
              value={form.latitude}
              onChange={set("latitude")}
            />
            <TextField
              id={`${uid}-lng`}
              label="Longitud"
              inputMode="decimal"
              value={form.longitude}
              onChange={set("longitude")}
            />
          </div>
          <CheckboxField
            id={`${uid}-active`}
            label="La sede está activa"
            checked={form.isActive}
            onCheckedChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
          />
        </div>
      </BottomSheet>
    </>
  );
}
