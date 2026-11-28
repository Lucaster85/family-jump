import Link from "next/link";
import { listRoles } from "@/modules/staff/queries/staff";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { Card, CardText, CardTitle, PageHeader, StatusBadge } from "@/ui";

export const metadata = { title: "Roles" };

export default async function RolesPage() {
  await requirePermission("staff.manage");
  const roles = await listRoles(getActionRuntime().getDb());
  return (
    <>
      <PageHeader
        title="Roles"
        description="Qué puede hacer cada rol, ordenados por nivel."
        helpTopic="roles-que-puede-hacer-cada-uno"
      />
      <ul className="flex flex-col gap-3">
        {roles.map((role) => (
          <li key={role.id}>
            <Link href={`/admin/roles/${role.id}`}>
              <Card className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle>{role.name}</CardTitle>
                  <CardText>{role.description}</CardText>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge tone="info">Nivel {role.level}</StatusBadge>
                  {role.isSystem ? <StatusBadge>Sistema</StatusBadge> : null}
                </div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
