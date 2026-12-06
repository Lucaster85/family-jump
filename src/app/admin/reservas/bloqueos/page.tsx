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
  searchParams: Promise<{ sede?: string; estado?: string }>;
}) {
  await requirePermission("bookings.capacity");
  const { sede, estado } = await searchParams;
  const db = getActionRuntime().getDb();
  const locations = await listActiveLocations(db);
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
        <EmptyState title="Primero cargá una sede" />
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
      />
    </>
  );
}
