"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  LookupSelect,
  StatusBadge,
  TextField,
  useToast,
} from "@/ui";
import { enrollDeviceAction, revokeDeviceAction } from "../actions/device-actions";

export interface DeviceCard {
  id: string;
  name: string;
  locationName: string;
  lastUsedAt: string | null;
  revoked: boolean;
}

/** Lista de puestos, "Enrolar este dispositivo" y revocar. Solo con ingreso personal. */
export function DevicesManager({ devices }: { devices: DeviceCard[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);
  const [revoking, setRevoking] = React.useState<DeviceCard | null>(null);

  async function enroll() {
    if (pending || !locationId) return;
    setPending(true);
    const result = await enrollDeviceAction({ name, locationId });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Este dispositivo quedó enrolado como puesto", "success");
    setOpen(false);
    router.refresh();
  }

  async function revoke() {
    if (!revoking || pending) return;
    setPending(true);
    const result = await revokeDeviceAction({ id: revoking.id });
    setPending(false);
    setRevoking(null);
    if (!result.ok) return toast.show(result.message, "error");
    toast.show("Puesto revocado", "success");
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <Button
          className="self-start"
          onClick={() => {
            setName("");
            setLocationId(null);
            setError(undefined);
            setOpen(true);
          }}
        >
          Enrolar este dispositivo
        </Button>
        {devices.length === 0 ? (
          <EmptyState
            title="Todavía no hay puestos"
            description="Enrolá la tablet o la computadora del local para operar con PIN."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {devices.map((device) => (
              <li key={device.id}>
                <Card className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle>{device.name}</CardTitle>
                    <CardText>
                      {device.locationName} ·{" "}
                      {device.lastUsedAt
                        ? `último uso ${new Date(device.lastUsedAt).toLocaleString("es-AR")}`
                        : "sin uso todavía"}
                    </CardText>
                  </div>
                  {device.revoked ? (
                    <StatusBadge tone="danger">Revocado</StatusBadge>
                  ) : (
                    <Button variant="outline" onClick={() => setRevoking(device)}>
                      Revocar
                    </Button>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title="Enrolar este dispositivo"
        description="Este navegador va a quedar como un puesto del local: se opera con el PIN de cada persona."
        footer={
          <Button onClick={enroll} disabled={pending || !name.trim() || !locationId}>
            Enrolar
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField
            id={`${uid}-name`}
            label="Nombre del puesto"
            required
            hint="Por ejemplo: Recepción"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={error}
          />
          <LookupSelect
            id={`${uid}-loc`}
            label="Sede"
            required
            lookupKey="locations"
            value={locationId}
            onChange={(id) => setLocationId(id)}
          />
        </div>
      </BottomSheet>
      <ConfirmDialog
        open={revoking !== null}
        destructive
        pending={pending}
        title="¿Revocar el puesto?"
        message={revoking ? `«${revoking.name}» deja de funcionar y se cortan sus sesiones.` : ""}
        confirmLabel="Revocar"
        onCancel={() => setRevoking(null)}
        onConfirm={revoke}
      />
    </>
  );
}
