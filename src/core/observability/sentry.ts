import * as Sentry from "@sentry/node";
import { scrubEvent } from "./scrub";

let initialized = false;

/**
 * Registro de errores (Sentry). Solo se activa si hay `SENTRY_DSN`. El ambiente va como etiqueta y todo
 * evento pasa por la limpieza de datos personales antes de salir. Esta versión del SDK no manda datos de las
 * personas por defecto; igual todo pasa por `scrubEvent`. Sin medición de rendimiento.
 */
export function initErrorReporting(options: {
  dsn: string | undefined;
  environment: string;
  service: "web" | "worker";
}): boolean {
  if (!options.dsn || initialized) return initialized;
  Sentry.init({
    dsn: options.dsn,
    environment: options.environment,
    tracesSampleRate: 0,
    initialScope: { tags: { service: options.service } },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) =>
      crumb.category === "console" || crumb.category === "http" ? null : crumb,
  });
  initialized = true;
  return true;
}

/** Manda un error al registro (si está activo). Nunca tira: el registro no puede romper el sistema. */
export function reportError(error: unknown, context?: Record<string, string>): void {
  if (!initialized) return;
  try {
    Sentry.withScope((scope) => {
      for (const [key, value] of Object.entries(context ?? {})) scope.setTag(key, value);
      Sentry.captureException(error);
    });
  } catch {
    // Sin registro disponible, el error ya quedó en el log del servidor.
  }
}

/**
 * Hook `onRequestError` de Next: los errores de los pedidos del servidor. Solo viaja la ruta como patrón
 * (por ejemplo `/admin/personal/[id]`), nunca la dirección real, los encabezados ni el cuerpo del pedido.
 */
export function captureRequestError(
  error: unknown,
  _request: unknown,
  context?: { routePath?: string; routeType?: string },
): void {
  reportError(error, {
    route: context?.routePath ?? "desconocida",
    routeType: context?.routeType ?? "desconocido",
  });
}
