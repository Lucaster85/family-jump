import { LocationsManager } from "@/modules/schedule/components/locations-manager";
import { listLocations } from "@/modules/schedule/queries/schedule";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Sedes" };

export default async function LocationsPage() {
  await requirePermission("settings.manage");
  const locations = await listLocations(getActionRuntime().getDb());
  return (
    <>
      <PageHeader
        title="Sedes"
        description="Los locales del negocio."
        helpTopic="horarios-de-apertura"
      />
      <LocationsManager locations={locations} />
    </>
  );
}
