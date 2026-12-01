import { Suspense } from "react";
import { buildMenu } from "@/core/auth/menu";
import { enabledModules } from "@/core/modules";
import { LoadingState } from "@/ui";
import { AdminShell } from "@/modules/staff-auth/components/admin-shell";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { getCurrentStaff } from "@/modules/staff-auth/server";

/**
 * Marco del sistema interno. Con sesión del personal arma el menú con los PERMISOS EFECTIVOS de quien
 * opera (en un puesto con PIN, solo lo que admite PIN). Ocultar un ítem no es seguridad: cada pantalla y
 * cada acción vuelven a validar con `authorize`. Sin sesión (ingreso) no muestra el marco.
 */
async function Shell({ children }: { children: React.ReactNode }) {
  const current = await getCurrentStaff();
  let menu = null;
  if (current) {
    const permissions = current.session.staffMemberId
      ? await getActionRuntime()
          .getAuthContext(current.session)
          .getPermissions(current.session.staffMemberId)
      : new Map<string, number | null>();
    menu = buildMenu({
      isSuperadmin: current.session.isSuperadmin,
      permissions,
      method: current.session.method,
      modules: await enabledModules(),
    }).map((entry) => ({ href: entry.href, label: entry.label, iconName: entry.icon }));
  }
  return (
    <AdminShell
      menu={menu}
      userName={current?.staffMemberName ?? null}
      isStation={current?.session.method === "pin"}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingState />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
