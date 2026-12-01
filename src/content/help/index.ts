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
    id: "preguntas-frecuentes-de-la-web",
    category: "Web",
    title: "Preguntas frecuentes de la web",
    keywords: [
      "preguntas",
      "frecuentes",
      "faq",
      "ayuda publica",
      "web",
      "ocultar",
      "ordenar",
      "respuesta",
      "buscador",
    ],
    file: "preguntas-frecuentes-de-la-web.md",
    screens: ["/admin/web/preguntas-frecuentes"],
  },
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
    screens: ["/admin/permisos/[permiso]"],
  },
  {
    id: "entrar-al-sistema",
    category: "Cuenta",
    title: "Entrar al sistema",
    keywords: [
      "ingresar",
      "entrar",
      "usuario",
      "contraseña",
      "segundo factor",
      "codigo",
      "aplicacion",
      "perfil",
      "cambiar contraseña",
    ],
    file: "entrar-al-sistema.md",
    screens: ["/admin/ingresar", "/admin/perfil", "/admin"],
  },
  {
    id: "enrolar-una-tablet-o-una-computadora-como-puesto",
    category: "Administración",
    title: "Enrolar una tablet o una computadora como puesto",
    keywords: ["puesto", "enrolar", "tablet", "dispositivo", "computadora", "recepcion", "revocar"],
    file: "enrolar-una-tablet-o-una-computadora-como-puesto.md",
    screens: ["/admin/dispositivos"],
  },
  {
    id: "operar-con-pin-y-cambiar-de-operador",
    category: "Cuenta",
    title: "Operar con PIN y cambiar de operador",
    keywords: ["pin", "operador", "operar", "cambiar de operador", "puesto", "tablet"],
    file: "operar-con-pin-y-cambiar-de-operador.md",
    screens: ["/admin/operador"],
  },
  {
    id: "cuando-el-sistema-te-pide-el-pin",
    category: "Cuenta",
    title: "Cuándo el sistema te pide el PIN",
    keywords: ["pin", "pide el pin", "confirmar", "caja", "accion sensible"],
    file: "cuando-el-sistema-te-pide-el-pin.md",
    screens: [],
  },
  {
    id: "autorizar-una-accion-de-otra-persona",
    category: "Cuenta",
    title: "Autorizar una acción de otra persona",
    keywords: ["autorizar", "autorizacion", "pin", "encargado", "anular", "descuento"],
    file: "autorizar-una-accion-de-otra-persona.md",
    screens: [],
  },
  {
    id: "si-te-bloqueaste-u-olvidaste-la-contrasena",
    category: "Cuenta",
    title: "Si te bloqueaste u olvidaste la contraseña",
    keywords: [
      "bloqueo",
      "bloqueado",
      "olvide",
      "contraseña",
      "pin bloqueado",
      "desbloquear",
      "segundo factor",
      "perdi el celular",
    ],
    file: "si-te-bloqueaste-u-olvidaste-la-contrasena.md",
    screens: [],
  },
  {
    id: "como-usar-la-ayuda",
    category: "Ayuda",
    title: "Cómo usar la ayuda",
    keywords: [
      "ayuda",
      "buscar",
      "buscador",
      "tema",
      "boton de ayuda",
      "signo de pregunta",
      "ayuda de la pantalla",
    ],
    file: "como-usar-la-ayuda.md",
    screens: ["/admin/ayuda", "/admin/ayuda/[tema]"],
  },
  {
    id: "datos-y-marca-del-negocio",
    category: "Configuración",
    title: "Datos y marca del negocio",
    keywords: [
      "negocio",
      "marca",
      "logo",
      "colores",
      "contacto",
      "redes",
      "seguridad",
      "nombre comercial",
      "plataforma",
    ],
    file: "datos-y-marca-del-negocio.md",
    screens: [
      "/admin/configuracion/negocio",
      "/admin/configuracion/seguridad",
      "/admin/plataforma",
    ],
  },
];
