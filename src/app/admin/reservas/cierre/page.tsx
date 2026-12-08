import { listZones, locationTimeZone } from "@/core/bookings";
import { listActiveLocations } from "@/core/catalog";
import { businessDate, isValidDateOnly, nowUtc } from "@/core/dates";
import { ClosingWizard } from "@/modules/bookings/components/closing-wizard";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Cerrar un día" };

/** Cerrar un día con reservas (plan de la etapa 4, paso RS12). `bookings.capacity`. */
export default async function ClosingPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string; fecha?: string; zona?: string }>;
}) {
  await requirePermission("bookings.capacity");
  const { sede, fecha, zona } = await searchParams;
  const runtime = getActionRuntime();
  const db = runtime.getDb();
  const session = await runtime.getStaffSession();
  const all = await listActiveLocations(db);
  const locations = session?.isSuperadmin
    ? all
    : all.filter((l) => session?.locationIds.includes(l.id));
  const header = (
    <PageHeader
      title="Cerrar un día"
      description="Para cerrar un día o un horario que ya tiene reservas."
      helpTopic="cerrar-un-dia-con-reservas"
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
  const [timeZone, zones, canChange] = await Promise.all([
    locationTimeZone(db, location.id),
    listZones(db, location.id),
    hasPermission("bookings.cancel"),
  ]);
  return (
    <>
      {header}
      <ClosingWizard
        key={location.id}
        locationId={location.id}
        locations={locations}
        zones={zones.map((z) => ({ id: z.id, name: z.name }))}
        today={businessDate(nowUtc(), timeZone)}
        initial={{
          date: fecha && isValidDateOnly(fecha) ? fecha : null,
          zoneId: zones.some((z) => z.id === zona) ? zona! : null,
        }}
        canChange={canChange}
      />
    </>
  );
}
