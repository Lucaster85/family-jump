"use client";

import { usePathname } from "next/navigation";
import * as React from "react";
import { AdminFrame, type NavItem } from "@/ui";
import { LogoutButton } from "./logout-button";

/**
 * Marco del sistema interno. El ingreso (`/admin/ingresar`) nunca lleva marco, aunque en medio del
 * ingreso ya haya una sesión: si el árbol cambiara a mitad de camino, la pantalla se reiniciaría y
 * se perderían, por ejemplo, los códigos de respaldo que se muestran una sola vez.
 */
export function AdminShell({
  menu,
  userName,
  isStation,
  children,
}: {
  menu: NavItem[] | null;
  userName: string | null;
  isStation: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (!menu || pathname === "/admin/ingresar") return <>{children}</>;
  return (
    <AdminFrame items={menu} brandName="Family Jump">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-muted-foreground">{userName}</p>
        <LogoutButton
          label={isStation ? "Cambiar de operador" : "Cerrar sesión"}
          redirectTo={isStation ? "/admin/operador" : "/admin/ingresar"}
        />
      </div>
      {children}
    </AdminFrame>
  );
}
