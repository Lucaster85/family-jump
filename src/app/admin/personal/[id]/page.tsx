import { notFound } from "next/navigation";
import { StaffDetail } from "@/modules/staff/components/staff-detail";
import { getStaffDetail } from "@/modules/staff/queries/staff";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Ficha de la persona" };

export default async function StaffDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("staff.manage");
  const { id } = await params;
  const detail = await getStaffDetail(getActionRuntime().getDb(), id);
  if (!detail) notFound();
  const { member } = detail;
  return (
    <>
      <PageHeader
        title={`${member.firstName} ${member.lastName}`}
        description={detail.roleName}
        helpTopic="agregar-una-persona-al-equipo"
      />
      <StaffDetail
        person={{
          id: member.id,
          firstName: member.firstName,
          lastName: member.lastName,
          email: member.email,
          phone: member.phone,
          isActive: member.isActive,
          roleId: member.roleId,
          roleName: detail.roleName,
          locations: detail.locations,
          extras: detail.extras.map((e) => ({
            permission: e.permission,
            reason: e.reason,
            createdBy: e.createdBy,
            createdAt: e.createdAt,
          })),
          createdAt: member.createdAt,
          updatedAt: member.updatedAt,
          createdBy: member.createdBy,
          updatedBy: member.updatedBy,
        }}
      />
    </>
  );
}
