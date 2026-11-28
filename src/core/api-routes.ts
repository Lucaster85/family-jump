/**
 * Lista permitida de rutas de `src/app/api/`. Cada una con su protección anotada. Una ruta nueva
 * se suma acá a propósito (una prueba estructural falla si existe una que no figura).
 * Más adelante se suman los avisos de pago (firma validada y consulta a la API antes de actuar).
 */
export interface AllowedApiRoute {
  /** Ruta tal como figura en `src/app`, con sus segmentos dinámicos. */
  route: string;
  protection: string;
}

export const ALLOWED_API_ROUTES: readonly AllowedApiRoute[] = [
  {
    route: "/api/auth/[...all]",
    protection:
      "Pública por naturaleza (ingreso de clientes). Límite de pedidos por IP y email; las rutas que dependen de un email se apagan sin servicio de email; rutas sin uso bloqueadas.",
  },
  {
    route: "/api/health",
    protection:
      "Pública. No devuelve datos: solo si la base responde y no hay migraciones pendientes.",
  },
  {
    route: "/api/lookups/[key]",
    protection:
      "Exige sesión del personal (no permiso). Devuelve solo identificador y nombre, nunca clientes, menores ni dinero.",
  },
];
