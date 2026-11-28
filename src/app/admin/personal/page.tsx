import { StaffManager } from "@/modules/staff/components/staff-manager";
import { listStaff } from "@/modules/staff/queries/staff";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Personal" };

export default async function StaffPage() {
  await requirePermission("staff.manage");
  const staff = await listStaff(getActionRuntime().getDb());
  return (
    <>
      <PageHeader
        title="Personal"
        description="Las personas del equipo y su rol."
        helpTopic="agregar-una-persona-al-equipo"
      />
      <StaffManager staff={staff} />
    </>
  );
}
