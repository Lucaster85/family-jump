import { getBoardDay, listZones, locationTimeZone } from "@/core/bookings";
import { listActiveLocations } from "@/core/catalog";
import { businessDate, nowUtc } from "@/core/dates";
import { BookingBoard } from "@/modules/bookings/components/booking-board";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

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
  const header = (
    <PageHeader
      title="Reservas"
      description="Los turnos de cada zona, en vivo."
      helpTopic="el-tablero-de-reservas"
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
  const [initialDay, zones, canBlock] = await Promise.all([
    getBoardDay(db, { locationId: location.id, date: today }),
    listZones(db, location.id),
    hasPermission("bookings.capacity"),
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
      />
    </>
  );
}
