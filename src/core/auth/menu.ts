import { PERMISSIONS, type PermissionKey } from "./permissions";

/**
 * Menú del sistema interno (P14): se arma con los permisos efectivos de quien opera. Cada entrada
 * declara el permiso que la muestra. Ocultar un ítem NO es seguridad: cada pantalla y cada acción
 * vuelven a validar con `authorize`.
 */
export interface MenuEntry {
  href: string;
  label: string;
  /** Mismo nombre que la categoría de ayuda. */
  group: string;
  /** Sin permiso: la ven todas las personas del personal (por ejemplo, la ayuda). */
  permission?: PermissionKey;
  /** Si el sistema está en un puesto con PIN, ¿se muestra? Solo las que admiten PIN (D4). */
  position: number;
}

export const ADMIN_MENU: readonly MenuEntry[] = [
  {
    href: "/admin/personal",
    label: "Personal",
    group: "Administración",
    permission: "staff.manage",
    position: 10,
  },
  {
    href: "/admin/roles",
    label: "Roles",
    group: "Administración",
    permission: "staff.manage",
    position: 20,
  },
  {
    href: "/admin/dispositivos",
    label: "Dispositivos",
    group: "Administración",
    permission: "devices.manage",
    position: 30,
  },
  {
    href: "/admin/auditoria",
    label: "Auditoría",
    group: "Administración",
    permission: "audit.view",
    position: 40,
  },
  {
    href: "/admin/importaciones",
    label: "Importaciones",
    group: "Administración",
    permission: "settings.manage",
    position: 50,
  },
  {
    href: "/admin/configuracion/horarios",
    label: "Horarios",
    group: "Configuración",
    permission: "settings.manage",
    position: 60,
  },
  {
    href: "/admin/configuracion/feriados-y-dias-especiales",
    label: "Feriados",
    group: "Configuración",
    permission: "settings.manage",
    position: 70,
  },
  {
    href: "/admin/configuracion/sedes",
    label: "Sedes",
    group: "Configuración",
    permission: "settings.manage",
    position: 80,
  },
  // La ayuda es el último ítem y no depende de ningún permiso.
  { href: "/admin/ayuda", label: "Ayuda", group: "Ayuda", position: 1000 },
];

/**
 * Entradas visibles para una sesión. En un puesto con PIN solo se ven las pantallas cuyos permisos
 * admiten PIN; configuración, personal y roles, auditoría y reportes de dinero no existen ahí.
 */
export function buildMenu(options: {
  isSuperadmin: boolean;
  permissions: ReadonlySet<string> | ReadonlyMap<string, unknown>;
  method: "password" | "pin";
}): MenuEntry[] {
  const has = (permission: string) =>
    options.permissions instanceof Map
      ? options.permissions.has(permission)
      : (options.permissions as ReadonlySet<string>).has(permission);
  return ADMIN_MENU.filter((entry) => {
    if (!entry.permission) return true;
    if (options.method === "pin" && !PERMISSIONS[entry.permission].allowsPin) return false;
    return options.isSuperadmin || has(entry.permission);
  }).sort((a, b) => a.position - b.position);
}
