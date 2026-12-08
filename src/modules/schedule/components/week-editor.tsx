"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  TimeRangeField,
  useToast,
  WarningLink,
} from "@/ui";
import { saveDayHoursAction } from "../actions/schedule-actions";
import type { DaySchedule } from "../queries/schedule";

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

/** La semana como siete tarjetas: tocar un día para poner sus horarios o marcarlo cerrado. */
export function WeekEditor({ locationId, week }: { locationId: string; week: DaySchedule[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [day, setDay] = React.useState<DaySchedule | null>(null);
  const [ranges, setRanges] = React.useState<{ opensAt: string; closesAt: string }[]>([]);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  const [outside, setOutside] = React.useState<string>();

  function open(target: DaySchedule) {
    setDay(target);
    setRanges(target.ranges.map((range) => ({ ...range })));
    setError(undefined);
  }

  async function save(next: { opensAt: string; closesAt: string }[]) {
    if (!day || pending) return;
    setPending(true);
    const result = await saveDayHoursAction({ locationId, weekday: day.weekday, ranges: next });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.show(next.length ? "Horario guardado" : "El día quedó cerrado", "success");
    // Etapa 4 (RS2): reservas en franjas que quedan fuera de horario.
    setOutside(result.data?.warning ?? undefined);
    setDay(null);
    router.refresh();
  }

  return (
    <>
      {outside ? (
        <WarningLink
          text={outside}
          href={`/admin/reservas/cierre?sede=${locationId}`}
          label="Ver y resolver esas reservas"
        />
      ) : null}
      <ul className="flex flex-col gap-3">
        {week.map((item) => (
          <li key={item.weekday}>
            <button type="button" className="w-full text-left" onClick={() => open(item)}>
              <Card className="flex items-center justify-between gap-3">
                <CardTitle>{DAYS[item.weekday - 1]}</CardTitle>
                <CardText>
                  {item.ranges.length
                    ? item.ranges.map((r) => `${r.opensAt} a ${r.closesAt}`).join(" · ")
                    : "Cerrado"}
                </CardText>
              </Card>
            </button>
          </li>
        ))}
      </ul>
      <BottomSheet
        open={day !== null}
        onOpenChange={(value) => !value && setDay(null)}
        title={day ? DAYS[day.weekday - 1] : ""}
        description="Podés cargar más de un tramo (por ejemplo, mañana y tarde)."
        footer={
          <>
            <Button variant="outline" disabled={pending} onClick={() => save([])}>
              Marcar cerrado
            </Button>
            <Button disabled={pending || ranges.length === 0} onClick={() => save(ranges)}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {ranges.map((range, index) => (
            <div key={index} className="grid grid-cols-[1fr_auto] items-end gap-2">
              <TimeRangeField
                id={`${uid}-r${index}`}
                fromLabel="Abre"
                toLabel="Cierra"
                from={range.opensAt}
                to={range.closesAt}
                onChange={(opensAt, closesAt) =>
                  setRanges((r) => r.map((x, i) => (i === index ? { opensAt, closesAt } : x)))
                }
              />
              <Button
                variant="ghost"
                aria-label="Quitar tramo"
                onClick={() => setRanges((r) => r.filter((_, i) => i !== index))}
              >
                Quitar
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            onClick={() => setRanges((r) => [...r, { opensAt: "10:00", closesAt: "20:00" }])}
          >
            Agregar tramo
          </Button>
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </>
  );
}
