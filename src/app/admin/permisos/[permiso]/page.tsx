import Link from "next/link";
import { notFound } from "next/navigation";
import { PERMISSIONS, isPermissionKey } from "@/core/auth/permissions";
import { whoCanDo } from "@/modules/staff/queries/staff";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { Card, CardText, CardTitle, EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Quién puede hacer esto" };

/** "Quién puede hacer esto": separa quién lo tiene por su rol y quién por un permiso extra. */
export default async function WhoCanPage({ params }: { params: Promise<{ permiso: string }> }) {
  await requirePermission("staff.manage");
  const { permiso } = await params;
  if (!isPermissionKey(permiso)) notFound();
  const result = await whoCanDo(getActionRuntime().getDb(), permiso);
  const definition = PERMISSIONS[permiso];
  return (
    <>
      <PageHeader
        title={definition.name}
        description={definition.description}
        helpTopic="darle-a-alguien-un-permiso-extra"
      />
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-2">
          <CardTitle>Por su rol</CardTitle>
          {result.byRole.length === 0 ? (
            <CardText>Nadie lo tiene por su rol.</CardText>
          ) : (
            result.byRole.map((p) => (
              <Link key={p.id} href={`/admin/personal/${p.id}`} className="flex justify-between">
                <span>{p.name}</span>
                <span className="text-muted-foreground">{p.roleName}</span>
              </Link>
            ))
          )}
        </Card>
        <Card className="flex flex-col gap-2">
          <CardTitle>Por un permiso extra</CardTitle>
          {result.byExtra.length === 0 ? (
            <CardText>Nadie lo tiene como permiso extra.</CardText>
          ) : (
            result.byExtra.map((p) => (
              <Link key={p.id} href={`/admin/personal/${p.id}`} className="flex flex-col">
                <span>{p.name}</span>
                <span className="text-sm text-muted-foreground">Motivo: {p.reason}</span>
              </Link>
            ))
          )}
        </Card>
        {result.byRole.length + result.byExtra.length === 0 ? (
          <EmptyState title="Nadie puede hacer esto todavía" />
        ) : null}
      </div>
    </>
  );
}
