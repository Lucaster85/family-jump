import { getBoardDay, listZones, locationTimeZone } from "@/core/bookings";
import { listActiveLocations } from "@/core/catalog";
import { businessDate, nowUtc } from "@/core/dates";
import { BookingBoard } from "@/modules/bookings/components/booking-board";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import Link from "next/link";
import { EmptyState, PageHeader, icons } from "@/ui";

export const metadata = { title: "Reservas" };

/** El tablero de reservas (plan de la etapa 4, paso RS5). `bookings.view`. */
export default async function BookingsBoardPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string }>;
}) {
  await requirePermission("bookings.view");
  const { sede } = await searchParams;
  const runtime = getActionRuntime();
  const db = runtime.getDb();
  const session = await runtime.getStaffSession();
  const all = await listActiveLocations(db);
  // Solo las sedes donde trabaja quien opera (el superadmin, todas).
  const locations = session?.isSuperadmin
    ? all
    : all.filter((l) => session?.locationIds.includes(l.id));
  const canCreateHeader = await hasPermission("bookings.create");
  const canCloseHeader = await hasPermission("bookings.capacity");
  const header = (
    <PageHeader
      title="Reservas"
      description="Los turnos de cada zona, en vivo."
      helpTopic="el-tablero-de-reservas"
      action={
        <div className="flex flex-wrap gap-2">
          {canCloseHeader ? (
            <Link
              href={`/admin/reservas/cierre${sede ? `?sede=${sede}` : ""}`}
              className="inline-flex min-h-11 items-center rounded-ui border-2 border-border px-4 font-medium"
            >
              Cerrar un día
            </Link>
          ) : null}
          {canCreateHeader ? (
            <Link
              href={`/admin/reservas/nueva${sede ? `?sede=${sede}` : ""}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-ui bg-brand px-4 font-medium text-brand-foreground hover:opacity-90"
            >
              <icons.Plus className="size-5" aria-hidden /> Nueva reserva
            </Link>
          ) : null}
        </div>
      }
    />
  );
  const location = locations.find((l) => l.id === sede) ?? locations[0];
  if (!location)
    return (
      <>
        {header}
        <EmptyState
          title="No tenés una sede asignada"
          description="Pedile a un administrador que te asigne la sede en Personal."
        />
      </>
    );
  const today = businessDate(nowUtc(), await locationTimeZone(db, location.id));
  const [initialDay, zones, canBlock, canCreate] = await Promise.all([
    getBoardDay(db, { locationId: location.id, date: today }),
    listZones(db, location.id),
    hasPermission("bookings.capacity"),
    hasPermission("bookings.create"),
  ]);
  return (
    <>
      {header}
      <BookingBoard
        locationId={location.id}
        locations={locations}
        today={today}
        initialDay={JSON.parse(JSON.stringify(initialDay))}
        zones={zones.map((z) => ({ id: z.id, name: z.name }))}
        canBlock={canBlock}
        canCreate={canCreate}
      />
    </>
  );
}
