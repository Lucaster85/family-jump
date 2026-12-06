import type { ModuleKey } from "../modules/modules";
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
  /** Nombre del ícono (de src/ui/icons.ts). */
  icon: string;
  /** Solo para quien ingresó con usuario y contraseña (no desde un puesto con PIN). */
  passwordOnly?: boolean;
  /** Solo para el superadmin. */
  superadminOnly?: boolean;
  /** Módulo que tiene que estar prendido para que la entrada aparezca. */
  module?: ModuleKey;
  position: number;
}

export const ADMIN_MENU: readonly MenuEntry[] = [
  // Etapa 4 (A23): la pantalla que recepción usa todo el día va primera (y en la barra de abajo).
  {
    href: "/admin/reservas",
    icon: "CalendarCheck",
    label: "Reservas",
    group: "Reservas",
    permission: "bookings.view",
    module: "bookings",
    position: 1,
  },
  {
    href: "/admin/reservas/zonas",
    icon: "LayoutGrid",
    label: "Zonas y aforo",
    group: "Reservas",
    permission: "bookings.setup",
    module: "bookings",
    position: 46,
  },
  {
    href: "/admin/reservas/bloqueos",
    icon: "Ban",
    label: "Bloqueos",
    group: "Reservas",
    permission: "bookings.capacity",
    module: "bookings",
    position: 47,
  },
  {
    href: "/admin/catalogo/venta-web",
    icon: "Globe",
    label: "Venta web",
    group: "Catálogo",
    permission: "catalog.web_pause",
    position: 48,
  },
  {
    href: "/admin/clientes",
    icon: "Users",
    label: "Clientes",
    group: "Clientes",
    permission: "customers.view",
    position: 5,
  },
  {
    href: "/admin/clientes/instituciones",
    icon: "Building2",
    label: "Instituciones",
    group: "Clientes",
    permission: "customers.view",
    module: "groups",
    position: 6,
  },
  {
    href: "/admin/catalogo",
    icon: "Package",
    label: "Productos",
    group: "Catálogo",
    permission: "catalog.manage",
    position: 41,
  },
  {
    href: "/admin/catalogo/categorias",
    icon: "Tags",
    label: "Categorías",
    group: "Catálogo",
    permission: "catalog.manage",
    position: 42,
  },
  {
    href: "/admin/catalogo/promociones",
    icon: "Percent",
    label: "Promociones",
    group: "Catálogo",
    permission: "promotions.manage",
    position: 43,
  },
  {
    href: "/admin/catalogo/probar-precios",
    icon: "Calculator",
    label: "Probar precios",
    group: "Catálogo",
    permission: "catalog.manage",
    position: 44,
  },
  {
    href: "/admin/legales",
    icon: "FileText",
    label: "Textos legales",
    group: "Legales",
    permission: "legal.edit",
    module: "consents",
    position: 45,
  },
  {
    href: "/admin/personal",
    icon: "Users",
    label: "Personal",
    group: "Administración",
    permission: "staff.manage",
    position: 10,
  },
  {
    href: "/admin/roles",
    icon: "UserCog",
    label: "Roles",
    group: "Administración",
    permission: "staff.manage",
    position: 20,
  },
  {
    href: "/admin/dispositivos",
    icon: "Tablet",
    label: "Dispositivos",
    group: "Administración",
    permission: "devices.manage",
    position: 30,
  },
  {
    href: "/admin/auditoria",
    icon: "ClipboardList",
    label: "Auditoría",
    group: "Administración",
    permission: "audit.view",
    position: 40,
  },
  {
    href: "/admin/importaciones",
    icon: "FileUp",
    label: "Importaciones",
    group: "Administración",
    permission: "settings.manage",
    position: 50,
  },
  {
    href: "/admin/configuracion/horarios",
    icon: "CalendarDays",
    label: "Horarios",
    group: "Configuración",
    permission: "settings.manage",
    position: 60,
  },
  {
    href: "/admin/configuracion/feriados-y-dias-especiales",
    icon: "CalendarDays",
    label: "Feriados",
    group: "Configuración",
    permission: "settings.manage",
    position: 70,
  },
  {
    href: "/admin/configuracion/sedes",
    icon: "Building2",
    label: "Sedes",
    group: "Configuración",
    permission: "settings.manage",
    position: 80,
  },
  {
    href: "/admin/configuracion/negocio",
    icon: "Building2",
    label: "Datos y marca",
    group: "Configuración",
    permission: "settings.manage",
    position: 62,
  },
  {
    href: "/admin/configuracion/seguridad",
    icon: "ShieldCheck",
    label: "Seguridad",
    group: "Configuración",
    permission: "settings.manage",
    position: 64,
  },
  {
    href: "/admin/web/menu",
    icon: "Menu",
    label: "Menú de la web",
    group: "Web",
    permission: "web.manage",
    module: "cms",
    position: 51,
  },
  {
    href: "/admin/web/paginas",
    icon: "FileText",
    label: "Páginas",
    group: "Web",
    permission: "web.manage",
    module: "cms",
    position: 52,
  },
  {
    href: "/admin/web/banners",
    icon: "Megaphone",
    label: "Banners",
    group: "Web",
    permission: "web.manage",
    module: "cms",
    position: 53,
  },
  {
    href: "/admin/web/consultas",
    icon: "Mail",
    label: "Consultas",
    group: "Web",
    permission: "web.manage",
    module: "cms",
    position: 56,
  },
  {
    href: "/admin/web/medios",
    icon: "Images",
    label: "Medios",
    group: "Web",
    permission: "media.manage",
    module: "cms",
    position: 54,
  },
  {
    href: "/admin/web/preguntas-frecuentes",
    icon: "CircleHelp",
    label: "Preguntas frecuentes",
    group: "Web",
    permission: "faq.manage",
    module: "cms",
    position: 55,
  },
  {
    href: "/admin/plataforma",
    icon: "Settings",
    label: "Plataforma",
    group: "Plataforma",
    superadminOnly: true,
    position: 90,
  },
  {
    href: "/admin/perfil",
    icon: "KeyRound",
    label: "Mi perfil",
    group: "Cuenta",
    passwordOnly: true,
    position: 900,
  },
  // La ayuda es el último ítem y no depende de ningún permiso.
  { href: "/admin/ayuda", icon: "LifeBuoy", label: "Ayuda", group: "Ayuda", position: 1000 },
];

/**
 * Entradas visibles para una sesión. En un puesto con PIN solo se ven las pantallas cuyos permisos
 * admiten PIN; configuración, personal y roles, auditoría y reportes de dinero no existen ahí.
 */
export function buildMenu(options: {
  isSuperadmin: boolean;
  permissions: ReadonlySet<string> | ReadonlyMap<string, unknown>;
  method: "password" | "pin";
  /** Módulos prendidos. Si no se pasa, no se filtra por módulo. */
  modules?: ReadonlySet<string> | readonly string[];
}): MenuEntry[] {
  const enabled = options.modules ? new Set(options.modules) : null;
  const has = (permission: string) =>
    options.permissions instanceof Map
      ? options.permissions.has(permission)
      : (options.permissions as ReadonlySet<string>).has(permission);
  return ADMIN_MENU.filter((entry) => {
    if (entry.module && enabled && !enabled.has(entry.module)) return false;
    if (entry.passwordOnly && options.method === "pin") return false;
    if (entry.superadminOnly) return options.isSuperadmin && options.method === "password";
    if (!entry.permission) return true;
    if (options.method === "pin" && !PERMISSIONS[entry.permission].allowsPin) return false;
    return options.isSuperadmin || has(entry.permission);
  }).sort((a, b) => a.position - b.position);
}
