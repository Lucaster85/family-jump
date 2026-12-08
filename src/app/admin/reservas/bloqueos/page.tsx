import { listSlotBlocks, listZones, locationTimeZone } from "@/core/bookings";
import { listActiveLocations } from "@/core/catalog";
import { businessDate, nowUtc } from "@/core/dates";
import { BlocksManager } from "@/modules/bookings/components/blocks-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Bloqueos" };

/** Bloqueos de franjas (plan de la etapa 4, paso RS2). `bookings.capacity`. */
export default async function BlocksPage({
  searchParams,
}: {
  searchParams: Promise<{
    sede?: string;
    estado?: string;
    fecha?: string;
    desde?: string;
    zona?: string;
  }>;
}) {
  await requirePermission("bookings.capacity");
  const { sede, estado, fecha, desde, zona } = await searchParams;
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
      title="Bloqueos"
      description="Restar lugares o cerrar turnos: un evento privado, mantenimiento."
      helpTopic="bloquear-franjas"
    />
  );
  const location = locations.find((l) => l.id === sede) ?? locations[0];
  if (!location)
    return (
      <>
        {header}
        <EmptyState title={all.length ? "No tenés una sede asignada" : "Primero cargá una sede"} />
      </>
    );
  const state = estado === "levantados" ? "lifted" : "active";
  const today = businessDate(nowUtc(), await locationTimeZone(db, location.id));
  const [zones, blocks] = await Promise.all([
    listZones(db, location.id),
    listSlotBlocks(db, location.id, state, today),
  ]);
  return (
    <>
      {header}
      <BlocksManager
        locationId={location.id}
        locations={locations}
        zones={zones.map((z) => ({ id: z.id, name: z.name }))}
        blocks={blocks}
        state={state}
        today={today}
        prefill={
          fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha)
            ? {
                date: fecha,
                time: desde && /^\d{2}:00$/.test(desde) ? desde : null,
                zoneId: zones.some((z) => z.id === zona) ? (zona ?? null) : null,
              }
            : undefined
        }
      />
    </>
  );
}
