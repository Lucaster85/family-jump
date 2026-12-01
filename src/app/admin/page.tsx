import { redirect } from "next/navigation";
import { buildMenu } from "@/core/auth/menu";
import { enabledModules } from "@/core/modules";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { getCurrentStaff } from "@/modules/staff-auth/server";
import { Card, CardText, CardTitle, EmptyState, PageHeader } from "@/ui";
import Link from "next/link";

export const metadata = { title: "Inicio" };

/** Inicio del sistema interno: atajos a lo que esta persona puede hacer. */
export default async function AdminHomePage() {
  const current = await getCurrentStaff();
  if (!current) redirect("/admin/ingresar");
  const permissions = current.session.staffMemberId
    ? await getActionRuntime()
        .getAuthContext(current.session)
        .getPermissions(current.session.staffMemberId)
    : new Map<string, number | null>();
  const shortcuts = buildMenu({
    isSuperadmin: current.session.isSuperadmin,
    permissions,
    method: current.session.method,
    modules: await enabledModules(),
  }).filter((entry) => entry.href !== "/admin/ayuda");
  return (
    <>
      <PageHeader
        title={`Hola, ${current.staffMemberName ?? ""}`}
        description={
          current.session.method === "pin" ? "Estás operando en este puesto." : undefined
        }
        helpTopic="entrar-al-sistema"
      />
      {shortcuts.length === 0 ? (
        <EmptyState
          title="Todavía no tenés nada para hacer acá"
          description="Pedile a un encargado que te asigne un rol."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {shortcuts.map((entry) => (
            <li key={entry.href}>
              <Link href={entry.href}>
                <Card>
                  <CardTitle>{entry.label}</CardTitle>
                  <CardText>{entry.group}</CardText>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
