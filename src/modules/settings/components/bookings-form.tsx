"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, TextField, useToast } from "@/ui";
import { saveBookingsSettingsAction } from "../actions/settings-actions";

export interface BookingsSettingsView {
  holdMinutes: number;
  horizonDays: number;
  receptionCurrentSlotMinutes: number;
  webCurrentSlotMinutes: number;
  webMaxPersons: number;
  customerReprogramHoursBefore: number;
  customerReprogramMax: number;
  reminderHoursBefore: number;
  defaultArrivalMinutes: number;
}

const FIELDS: { key: keyof BookingsSettingsView; label: string; hint: string }[] = [
  {
    key: "holdMinutes",
    label: "Minutos para pagar una reserva web",
    hint: "Mientras tanto el lugar queda retenido. De 5 a 60.",
  },
  {
    key: "horizonDays",
    label: "Días hacia adelante que se pueden reservar",
    hint: "De 14 a 365. Cambiarlo regenera los turnos.",
  },
  {
    key: "receptionCurrentSlotMinutes",
    label: "Recepción vende el turno en curso hasta (minutos)",
    hint: "Minutos después de empezar. De 0 a 50.",
  },
  {
    key: "webCurrentSlotMinutes",
    label: "La web vende el turno en curso hasta (minutos)",
    hint: "Con 0, la web solo vende turnos que no empezaron.",
  },
  {
    key: "webMaxPersons",
    label: "Personas por reserva web",
    hint: "Más que eso, por WhatsApp o en el local. De 1 a 100.",
  },
  {
    key: "customerReprogramHoursBefore",
    label: "El cliente cambia el día u hora hasta (horas antes)",
    hint: "Desde «Mis reservas». De 0 a 168.",
  },
  {
    key: "customerReprogramMax",
    label: "Veces que el cliente puede cambiar una reserva",
    hint: "De 0 a 5.",
  },
  {
    key: "reminderHoursBefore",
    label: "Recordatorio (horas antes)",
    hint: "De 2 a 72.",
  },
  {
    key: "defaultArrivalMinutes",
    label: "Llegar minutos antes (para saltos nuevos)",
    hint: "Lo propone la pestaña Salto de un producto nuevo. De 0 a 60.",
  },
];

/** Sección Reservas de la configuración del negocio (etapa 4, sección 4.8). */
export function BookingsSettingsForm({ value }: { value: BookingsSettingsView }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [form, setForm] = React.useState(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, String(value[f.key])])),
  );
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);

  async function save() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const payload = Object.fromEntries(
      FIELDS.map((f) => [f.key, Number(form[f.key] || "0")]),
    ) as unknown as BookingsSettingsView;
    const result = await saveBookingsSettingsAction(payload);
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Cambios guardados", "success");
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <CardTitle>Reservas</CardTitle>
        <CardText className="text-sm">
          Cuánto se retiene una reserva web, hasta cuándo se reserva y los avisos.
        </CardText>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((field) => (
          <TextField
            key={field.key}
            id={`${uid}-${field.key}`}
            label={field.label}
            hint={field.hint}
            inputMode="numeric"
            value={form[field.key]}
            onChange={(event) =>
              setForm((f) => ({ ...f, [field.key]: event.target.value.replace(/\D/g, "") }))
            }
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div>
        <Button disabled={pending} onClick={() => void save()}>
          Guardar
        </Button>
      </div>
    </Card>
  );
}
