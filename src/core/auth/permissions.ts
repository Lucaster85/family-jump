import type { ModuleKey } from "../modules/modules";

/**
 * Catálogo de permisos. **Definido en el código**, tipado, con nombre y descripción en español.
 * Agregar un permiso no requiere migración. Cada permiso declara qué roles de sistema lo reciben
 * por defecto (se asignan una sola vez; ver P14).
 *
 * En la etapa 0 se cargan los cuatro de D7 (administración). Los de administración exigen ingresar
 * con usuario y contraseña: no se pueden usar en un puesto con PIN (D4).
 */
export interface PermissionDefinition {
  group: string;
  name: string;
  description: string;
  /** Módulo al que pertenece: con el módulo apagado, el permiso no se muestra ni autoriza. */
  module?: ModuleKey;
  /** `true` si el permiso lleva un valor (un tope, por ejemplo el descuento máximo). */
  hasValue: boolean;
  /** `true` si se puede usar con PIN en un puesto del local (D4). */
  allowsPin: boolean;
  /** `key` de los roles de sistema que lo reciben por defecto. */
  defaultRoles: readonly string[];
  /** En un permiso con valor: el valor que recibe cada rol por defecto (por ejemplo, el tope de descuento). */
  defaultValues?: Readonly<Record<string, number>>;
}

function permission(definition: PermissionDefinition): PermissionDefinition {
  return definition;
}

export const PERMISSIONS = {
  "staff.manage": permission({
    group: "Administración",
    name: "Personal y roles",
    description: "Agregar personas, asignar roles y permisos extra, fijar PIN y desbloquear.",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "devices.manage": permission({
    group: "Administración",
    name: "Dispositivos enrolados",
    description: "Enrolar y revocar las tablets y computadoras del local.",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin", "manager"],
  }),
  "settings.manage": permission({
    group: "Administración",
    name: "Configuración del negocio",
    description: "Cambiar los datos del negocio, la marca, los horarios y la seguridad.",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "audit.view": permission({
    group: "Administración",
    name: "Auditoría",
    description: "Ver el registro de acciones sensibles del sistema.",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "customers.view": permission({
    group: "Clientes",
    name: "Ver clientes",
    description: "Buscar clientes y ver su ficha, su familia y sus notas para el ingreso.",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "customers.edit": permission({
    group: "Clientes",
    name: "Cargar y editar clientes",
    description: "Cargar clientes nuevos, editar sus datos y los de su familia.",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "customers.link_approve": permission({
    group: "Clientes",
    name: "Aprobar vínculos de cuenta",
    description:
      "Confirmar en recepción que una cuenta web es de la persona de una ficha (mostró su documento).",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "customers.merge": permission({
    group: "Clientes",
    name: "Unir fichas duplicadas",
    description: "Unir dos fichas de la misma persona y dos chicos repetidos de una familia.",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin", "manager"],
  }),
  "consents.collect": permission({
    group: "Clientes",
    name: "Tomar firmas",
    description: "Pedir la firma del consentimiento en la tablet del local y ver los PDF firmados.",
    module: "consents",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "catalog.manage": permission({
    group: "Catálogo",
    name: "Productos y precios",
    description:
      "Cargar productos, categorías, unidades de negocio, variantes, combos, paquetes y sus precios.",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "promotions.manage": permission({
    group: "Catálogo",
    name: "Promociones",
    description:
      "Cargar, pausar, ordenar y archivar las promociones (2x1, porcentaje, monto, precio especial).",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "bookings.setup": permission({
    group: "Reservas",
    name: "Zonas y aforo",
    description:
      "Cargar las zonas, su capacidad y su recambio, y las reglas de aforo por día, horario y fecha.",
    module: "bookings",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "bookings.view": permission({
    group: "Reservas",
    name: "Ver reservas",
    description: "Ver el tablero de franjas y aforo, buscar reservas y ver su detalle.",
    module: "bookings",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "bookings.create": permission({
    group: "Reservas",
    name: "Cargar reservas",
    description:
      "Cargar una reserva en recepción o por teléfono y cambiar sus participantes y sus notas.",
    module: "bookings",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "bookings.discount": permission({
    group: "Reservas",
    name: "Hacer descuentos",
    description:
      "Hacer un descuento en una reserva, hasta el tope (en porcentaje). Por encima, autoriza con su PIN alguien con un tope mayor.",
    module: "bookings",
    hasValue: true,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
    // Topes por defecto (punto 7 de 2.3 del plan de la etapa 4): se editan por rol y por persona.
    defaultValues: { admin: 100, manager: 30, reception: 10 },
  }),
  "bookings.cancel": permission({
    group: "Reservas",
    name: "Cancelar y reprogramar",
    description: "Cancelar una reserva o pasarla a otro día u hora.",
    module: "bookings",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager", "reception"],
  }),
  "bookings.capacity": permission({
    group: "Reservas",
    name: "Bloquear franjas",
    description:
      "Bloquear o cerrar franjas (un evento privado, mantenimiento) y cerrar un día que ya tiene reservas.",
    module: "bookings",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager"],
  }),
  "catalog.web_pause": permission({
    group: "Catálogo",
    name: "Pausar la venta web",
    description:
      "Pausar o volver a vender por la web un producto o un talle (por ejemplo, cuando se agotan las medias). Siempre pide el PIN.",
    hasValue: false,
    allowsPin: true,
    defaultRoles: ["admin", "manager"],
  }),
  "legal.edit": permission({
    group: "Legales",
    name: "Editar textos legales",
    description:
      "Editar el borrador de los textos de consentimiento, términos y privacidad, y su vigencia.",
    module: "consents",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "legal.publish": permission({
    group: "Legales",
    name: "Publicar textos legales",
    description: "Publicar una versión nueva de un texto legal y decidir si exige volver a firmar.",
    module: "consents",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin"],
  }),
  "web.manage": permission({
    group: "Web",
    name: "Páginas de la web",
    description: "Crear, editar, publicar y borrar las páginas de la web.",
    module: "cms",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin", "content_editor"],
  }),
  "media.manage": permission({
    group: "Web",
    name: "Biblioteca de medios",
    description: "Subir, editar y borrar las fotos y los videos de la web.",
    module: "cms",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin", "content_editor"],
  }),
  "faq.manage": permission({
    group: "Web",
    name: "Preguntas frecuentes de la web",
    description: "Agregar, editar, ordenar y ocultar las preguntas frecuentes de la web.",
    module: "cms",
    hasValue: false,
    allowsPin: false,
    defaultRoles: ["admin", "content_editor"],
  }),
} as const satisfies Record<string, PermissionDefinition>;

export type PermissionKey = keyof typeof PERMISSIONS;

export function isPermissionKey(key: string): key is PermissionKey {
  return Object.hasOwn(PERMISSIONS, key);
}

export function permissionsOfGroup(group: string): PermissionKey[] {
  return (Object.keys(PERMISSIONS) as PermissionKey[]).filter(
    (key) => PERMISSIONS[key].group === group,
  );
}
