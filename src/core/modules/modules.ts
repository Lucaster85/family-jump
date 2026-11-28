/**
 * Módulos que se prenden por instalación. El núcleo no asume que se venden saltos ni comida:
 * los rubros son módulos. Personal, configuración, auditoría y ayuda NO son módulos: están siempre.
 * Un módulo apagado oculta pantallas, menús y tareas, pero sus tablas existen en todas las instancias.
 */
export const MODULES = [
  { key: "bookings", name: "Reservas", description: "Franjas, reservas y aforo." },
  {
    key: "consents",
    name: "Consentimientos",
    description: "Fichas de clientes, hijos y firma en tablet.",
  },
  { key: "checkin", name: "Ingreso al local", description: "Control de ingreso y asistencia." },
  { key: "cash", name: "Cajas", description: "Apertura, cierre y movimientos de caja." },
  { key: "billing", name: "Facturación", description: "Ventas, pagos y comprobantes fiscales." },
  { key: "events", name: "Eventos y cumpleaños", description: "Eventos privados y cumpleaños." },
  {
    key: "groups",
    name: "Grupos y contingentes",
    description: "Escuelas y grupos con reservas en bloque.",
  },
  { key: "gift_cards", name: "Tarjetas de regalo", description: "Venta y canje de tarjetas." },
  {
    key: "cms",
    name: "Web y contenidos",
    description: "Páginas, medios y preguntas frecuentes de la web.",
  },
  { key: "incidents", name: "Incidentes", description: "Registro de incidentes del local." },
  { key: "gastronomy", name: "Gastronomía", description: "Comandas, mesas y cocina." },
  { key: "inventory", name: "Inventario", description: "Stock e insumos." },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];

export const MODULE_KEYS = MODULES.map((module) => module.key) as [ModuleKey, ...ModuleKey[]];

export function isModuleKey(value: string): value is ModuleKey {
  return (MODULE_KEYS as string[]).includes(value);
}
