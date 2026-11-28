import Link from "next/link";
import { businessDate } from "@/core/dates";
import { CalendarManager } from "@/modules/schedule/components/calendar-manager";
import { listCalendarEntries, listLocations } from "@/modules/schedule/queries/schedule";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Feriados y días especiales" };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string; pasados?: string }>;
}) {
  await requirePermission("settings.manage");
  const db = getActionRuntime().getDb();
  const locations = (await listLocations(db)).filter((location) => location.isActive);
  const { sede, pasados } = await searchParams;
  const current = locations.find((location) => location.id === sede) ?? locations[0];
  return (
    <>
      <PageHeader
        title="Feriados y días especiales"
        description="Una sola lista por fecha. Tocá un día para elegir: horario habitual, cerrado u horario especial."
        helpTopic="feriados-y-dias-especiales"
      />
      {!current ? (
        <EmptyState
          title="Primero cargá una sede"
          action={
            <Link className="font-semibold text-brand" href="/admin/configuracion/sedes">
              Ir a Sedes
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <CalendarManager
            locationId={current.id}
            importHref="/admin/importaciones"
            entries={await listCalendarEntries(db, current.id, {
              from: pasados ? undefined : businessDate(new Date(), current.timezone),
            })}
          />
          <Link
            className="text-center text-sm font-medium text-brand"
            href={`/admin/configuracion/feriados-y-dias-especiales?sede=${current.id}${pasados ? "" : "&pasados=1"}`}
          >
            {pasados ? "Ver solo los próximos" : "Ver también los pasados"}
          </Link>
        </div>
      )}
    </>
  );
}
