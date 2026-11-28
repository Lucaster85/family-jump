import Link from "next/link";
import { WeekEditor } from "@/modules/schedule/components/week-editor";
import { getWeekSchedule, listLocations } from "@/modules/schedule/queries/schedule";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Horarios" };

export default async function HoursPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string }>;
}) {
  await requirePermission("settings.manage");
  const db = getActionRuntime().getDb();
  const locations = (await listLocations(db)).filter((location) => location.isActive);
  const { sede } = await searchParams;
  const current = locations.find((location) => location.id === sede) ?? locations[0];
  return (
    <>
      <PageHeader
        title="Horarios de apertura"
        description="Tocá un día para cargar sus horarios o marcarlo cerrado. Un día sin horarios está cerrado."
        helpTopic="horarios-de-apertura"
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
          {locations.length > 1 ? (
            <nav className="flex flex-wrap gap-2" aria-label="Sedes">
              {locations.map((location) => (
                <Link
                  key={location.id}
                  href={`/admin/configuracion/horarios?sede=${location.id}`}
                  className={`rounded-full border px-4 py-2 text-base ${location.id === current.id ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}
                >
                  {location.name}
                </Link>
              ))}
            </nav>
          ) : null}
          <WeekEditor locationId={current.id} week={await getWeekSchedule(db, current.id)} />
        </div>
      )}
    </>
  );
}
