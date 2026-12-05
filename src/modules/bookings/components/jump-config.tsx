"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { MAX_SLOT_COUNT } from "@/core/bookings/jump";
import { Button, FoldSection, LookupSelect, Select, SwitchField, TextField, useToast } from "@/ui";
import { saveJumpConfigAction } from "../actions/jump-actions";

export interface JumpConfigView {
  zoneId: string;
  zoneName: string;
  slotCount: number;
  personsPerUnit: number;
  requiresConsent: boolean;
  arrivalMinutes: number;
  minAge: number | null;
  maxAge: number | null;
}

const hourOptions = Array.from({ length: MAX_SLOT_COUNT }, (_, i) => ({
  value: String(i + 1),
  label: i === 0 ? "1 hora" : `${i + 1} horas`,
}));

/**
 * Pestaña Salto de un producto `timed_service` (plan de la etapa 4, paso RS1): qué zona ocupa, cuántas
 * horas, cuántas personas por unidad, edades, llegada anticipada y si pide el consentimiento.
 */
export function JumpConfigTab({
  productId,
  config,
  defaultArrivalMinutes,
  consentsEnabled,
}: {
  productId: string;
  config: JumpConfigView | null;
  defaultArrivalMinutes: number;
  /** Con el módulo de consentimientos apagado no se muestra (se guarda verdadero y no se usa). */
  consentsEnabled: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [zoneId, setZoneId] = React.useState<string | null>(config?.zoneId ?? null);
  const [slotCount, setSlotCount] = React.useState(String(config?.slotCount ?? 1));
  const [persons, setPersons] = React.useState(String(config?.personsPerUnit ?? 1));
  const [consent, setConsent] = React.useState(config?.requiresConsent ?? true);
  const [arrival, setArrival] = React.useState(
    String(config?.arrivalMinutes ?? defaultArrivalMinutes),
  );
  const [minAge, setMinAge] = React.useState(config?.minAge?.toString() ?? "");
  const [maxAge, setMaxAge] = React.useState(config?.maxAge?.toString() ?? "");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>();
  const fieldError = (name: string) => fieldErrors?.[`config.${name}`]?.[0];
  const digits = (value: string) => value.replace(/\D/g, "");

  async function save() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    setFieldErrors(undefined);
    const result = await saveJumpConfigAction({
      productId,
      config: {
        zoneId: zoneId ?? "",
        slotCount,
        personsPerUnit: persons,
        requiresConsent: consentsEnabled ? consent : true,
        arrivalMinutes: arrival,
        minAge,
        maxAge,
      },
    });
    setPending(false);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
      setError(first ?? result.message);
      return;
    }
    toast.show("Salto guardado", "success");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {config ? null : (
        <p role="status" className="text-base font-medium text-warning">
          Falta configurar el salto: sin la zona y las horas no se puede reservar.
        </p>
      )}
      <LookupSelect
        id={`${uid}-zone`}
        label="Zona"
        lookupKey="zones"
        required
        value={zoneId}
        initialLabel={config?.zoneName}
        placeholder="Elegí la zona"
        error={fieldError("zoneId")}
        onChange={(value) => setZoneId(value)}
      />
      <Select
        id={`${uid}-hours`}
        label="Horas"
        options={hourOptions}
        value={slotCount}
        hint="Un salto de 2 horas ocupa dos turnos seguidos de la zona."
        onChange={(event) => setSlotCount(event.target.value)}
      />
      <TextField
        id={`${uid}-persons`}
        label="Personas por unidad"
        inputMode="numeric"
        value={persons}
        error={fieldError("personsPerUnit")}
        hint="Cuántos lugares ocupa cada unidad vendida: por ejemplo, 5 para un Family Pack."
        onChange={(event) => setPersons(digits(event.target.value))}
      />
      <TextField
        id={`${uid}-arrival`}
        label="Llegar minutos antes"
        inputMode="numeric"
        value={arrival}
        error={fieldError("arrivalMinutes")}
        hint="Se avisa en la web y en la confirmación: «Llegá 15 minutos antes»."
        onChange={(event) => setArrival(digits(event.target.value))}
      />
      <FoldSection title="Solo para algunas edades" defaultOpen={Boolean(minAge || maxAge)}>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id={`${uid}-min-age`}
            label="Desde (años)"
            inputMode="numeric"
            value={minAge}
            error={fieldError("minAge")}
            onChange={(event) => setMinAge(digits(event.target.value))}
          />
          <TextField
            id={`${uid}-max-age`}
            label="Hasta (años)"
            inputMode="numeric"
            value={maxAge}
            error={fieldError("maxAge")}
            onChange={(event) => setMaxAge(digits(event.target.value))}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Vacías: para todas las edades. La web no deja reservar a un chico fuera de la edad;
          recepción ve un aviso y puede seguir.
        </p>
      </FoldSection>
      {consentsEnabled ? (
        <SwitchField
          id={`${uid}-consent`}
          label="Pide el consentimiento"
          hint="Cada chico tiene que tener el consentimiento firmado para saltar."
          checked={consent}
          onCheckedChange={setConsent}
        />
      ) : null}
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
    </div>
  );
}
