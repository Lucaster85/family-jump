"use client";

import * as React from "react";

/**
 * La **pieza única en vivo** de la app (`02`, sección 5.d; plan de la etapa 4, 4.7). Toda pantalla en vivo
 * la usa; ninguna arma su propia consulta periódica.
 *
 * 1. Consulta cada N segundos (10 por defecto) y siempre pide el **estado completo** (`fetcher`).
 * 2. Si falla, reintenta con espera creciente: 1, 2, 4, 8… hasta 30 segundos.
 * 3. Cuando vuelve la conexión o la pestaña vuelve a estar a la vista, consulta enseguida.
 * 4. Con la pestaña oculta no consulta.
 * 5. Nunca queda desactualizada en silencio: `LiveStatus` muestra cuándo se actualizó y "Sin conexión".
 */

export const LIVE_INTERVAL_MS = 10_000;
export const LIVE_BACKOFF_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];

export interface LiveQueryState<T> {
  data: T | undefined;
  /** Hubo un error en la última consulta (lo que se ve puede estar viejo). */
  offline: boolean;
  loading: boolean;
  updatedAt: number | null;
  /** Consulta ya (por ejemplo, después de una acción). */
  refresh: () => void;
}

export function backoffDelay(failures: number): number {
  return LIVE_BACKOFF_MS[Math.min(failures, LIVE_BACKOFF_MS.length) - 1] ?? LIVE_BACKOFF_MS[0];
}

export function useLiveQuery<T>(
  /** Pide el estado completo. Lanza o devuelve `null` si no pudo. */
  fetcher: () => Promise<T | null>,
  options: { intervalMs?: number; initial?: T; key?: string } = {},
): LiveQueryState<T> {
  const intervalMs = options.intervalMs ?? LIVE_INTERVAL_MS;
  const [state, setState] = React.useState(() => ({
    data: options.initial,
    offline: false,
    loading: options.initial === undefined,
    updatedAt: options.initial === undefined ? null : Date.now(),
  }));
  const fetcherRef = React.useRef(fetcher);
  React.useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const kickRef = React.useRef<() => void>(() => {});
  const usedInitial = React.useRef(false);
  const hasInitial = options.initial !== undefined;

  React.useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    let inFlight = false;

    function schedule(delay: number) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void run(), delay);
    }

    async function run() {
      if (cancelled || inFlight) return;
      if (document.visibilityState === "hidden") return;
      inFlight = true;
      let result: T | null = null;
      try {
        result = await fetcherRef.current();
      } catch {
        result = null;
      }
      inFlight = false;
      if (cancelled) return;
      if (result !== null) {
        failures = 0;
        const data = result;
        setState({ data, offline: false, loading: false, updatedAt: Date.now() });
        schedule(intervalMs);
      } else {
        failures += 1;
        setState((current) => ({ ...current, offline: true, loading: false }));
        schedule(backoffDelay(failures));
      }
    }

    const kick = () => {
      if (timer) clearTimeout(timer);
      void run();
    };
    kickRef.current = kick;
    const onVisible = () => {
      if (document.visibilityState === "visible") kick();
      else if (timer) clearTimeout(timer);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", kick);

    // Con datos iniciales (los trajo el servidor), la primera consulta espera un intervalo; un cambio de
    // clave (otro día, otra zona) pide el estado completo enseguida.
    if (hasInitial && !usedInitial.current) {
      usedInitial.current = true;
      schedule(intervalMs);
    } else void run();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", kick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.key, intervalMs]);

  const refresh = React.useCallback(() => kickRef.current(), []);
  return { ...state, refresh };
}
