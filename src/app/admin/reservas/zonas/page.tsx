import { listActiveLocations } from "@/core/catalog";
import { listSlotTemplates, listZones } from "@/core/bookings";
import { ZonesManager } from "@/modules/bookings/components/zones-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Zonas y aforo" };

/** Zonas y aforo (plan de la etapa 4, paso RS1). `bookings.setup`, con el módulo de reservas. */
export default async function ZonesPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string; zona?: string }>;
}) {
  await requirePermission("bookings.setup");
  const { sede, zona } = await searchParams;
  const db = getActionRuntime().getDb();
  const locations = await listActiveLocations(db);
  const header = (
    <PageHeader
      title="Zonas y aforo"
      description="Las áreas del local, cuántas personas entran a la vez y cuándo cambia."
      helpTopic="zonas-aforo-y-franjas"
    />
  );
  const location = locations.find((l) => l.id === sede) ?? locations[0];
  if (!location)
    return (
      <>
        {header}
        <EmptyState
          title="Primero cargá una sede"
          description="Las zonas son de una sede: cargala en Configuración → Sedes."
        />
      </>
    );
  const zones = await listZones(db, location.id);
  const selected = zones.find((zone) => zone.id === zona) ?? null;
  const templates = selected ? await listSlotTemplates(db, selected.id) : [];
  return (
    <>
      {header}
      <ZonesManager
        locationId={location.id}
        locations={locations}
        zones={zones}
        selected={selected}
        templates={templates}
      />
    </>
  );
}
