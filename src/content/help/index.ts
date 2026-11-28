/**
 * Índice del centro de ayuda del sistema interno (docs/17, sección 2). Cada tema es un archivo
 * Markdown de esta carpeta. Un flujo nuevo suma un tema; un cambio de comportamiento en un flujo
 * documentado se refleja en su tema **en el mismo cambio** que el código.
 *
 * - `category`: el mismo nombre que el grupo del menú.
 * - `screens`: las direcciones de las pantallas que documenta (el botón de ayuda abre el tema de la pantalla actual).
 * - Cada archivo termina con un comentario `<!-- ref: … -->` con los archivos de código que implementan el flujo.
 */
export interface HelpTopic {
  id: string;
  category: string;
  title: string;
  keywords: string[];
  file: string;
  screens: string[];
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: "auditoria",
    category: "Administración",
    title: "Ver qué se hizo en el sistema (auditoría)",
    keywords: ["auditoria", "registro", "historial", "quien hizo", "cambios", "acciones sensibles"],
    file: "auditoria.md",
    screens: ["/admin/auditoria"],
  },
  {
    id: "importar-una-planilla",
    category: "Administración",
    title: "Importar una planilla",
    keywords: ["importar", "planilla", "excel", "csv", "cargar", "archivo", "subir"],
    file: "importar-una-planilla.md",
    screens: ["/admin/importaciones"],
  },
  {
    id: "horarios-de-apertura",
    category: "Configuración",
    title: "Horarios de apertura",
    keywords: [
      "horario",
      "horarios",
      "apertura",
      "cierre",
      "semana",
      "dias",
      "sede",
      "abierto",
      "cerrado",
    ],
    file: "horarios-de-apertura.md",
    screens: ["/admin/configuracion/horarios", "/admin/configuracion/sedes"],
  },
  {
    id: "feriados-y-dias-especiales",
    category: "Configuración",
    title: "Feriados y días especiales",
    keywords: [
      "feriado",
      "feriados",
      "dia especial",
      "horario especial",
      "cerrado",
      "importar feriados",
      "lunes",
    ],
    file: "feriados-y-dias-especiales.md",
    screens: ["/admin/configuracion/feriados-y-dias-especiales"],
  },
  {
    id: "agregar-una-persona-al-equipo",
    category: "Administración",
    title: "Agregar una persona al equipo",
    keywords: [
      "personal",
      "persona",
      "agregar",
      "alta",
      "equipo",
      "empleado",
      "usuario",
      "email",
      "rol",
    ],
    file: "agregar-una-persona-al-equipo.md",
    screens: ["/admin/personal"],
  },
  {
    id: "roles-que-puede-hacer-cada-uno",
    category: "Administración",
    title: "Roles: qué puede hacer cada uno",
    keywords: ["roles", "rol", "permisos", "nivel", "admin", "encargado", "recepcion", "jerarquia"],
    file: "roles-que-puede-hacer-cada-uno.md",
    screens: ["/admin/roles"],
  },
  {
    id: "darle-a-alguien-un-permiso-extra",
    category: "Administración",
    title: "Darle a alguien un permiso extra",
    keywords: [
      "permiso extra",
      "permisos",
      "extra",
      "motivo",
      "quien puede hacer esto",
      "excepcion",
    ],
    file: "darle-a-alguien-un-permiso-extra.md",
    screens: ["/admin/permisos"],
  },
];
