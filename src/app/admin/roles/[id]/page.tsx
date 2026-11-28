import { notFound } from "next/navigation";
import { loadActorFacts } from "@/core/staff";
import { RoleEditor } from "@/modules/staff/components/role-editor";
import { getRoleDetail } from "@/modules/staff/queries/staff";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Rol" };

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("staff.manage");
  const { id } = await params;
  const db = getActionRuntime().getDb();
  const detail = await getRoleDetail(db, id);
  if (!detail) notFound();
  const facts = await loadActorFacts(db, actor);
  return (
    <>
      <PageHeader
        title={detail.role.name}
        description={detail.role.description ?? undefined}
        helpTopic="roles-que-puede-hacer-cada-uno"
      />
      <RoleEditor
        role={detail.role}
        permissions={detail.permissions}
        editable={detail.role.level < facts.level}
      />
    </>
  );
}
