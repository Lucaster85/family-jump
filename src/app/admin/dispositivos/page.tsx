import { listDevices } from "@/core/staff-auth";
import { DevicesManager } from "@/modules/staff-auth/components/devices-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Dispositivos" };

export default async function DevicesPage() {
  await requirePermission("devices.manage");
  const rows = await listDevices(getActionRuntime().getDb());
  return (
    <>
      <PageHeader
        title="Dispositivos"
        description="Las tablets y computadoras del local, enroladas como puestos."
        helpTopic="enrolar-una-tablet-o-una-computadora-como-puesto"
      />
      <DevicesManager
        devices={rows.map((r) => ({
          id: r.device.id,
          name: r.device.name,
          locationName: r.locationName,
          lastUsedAt: r.device.lastUsedAt?.toISOString() ?? null,
          revoked: Boolean(r.device.revokedAt),
        }))}
      />
    </>
  );
}
