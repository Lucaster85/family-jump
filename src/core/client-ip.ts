/** Dirección IP del pedido: primer valor de `x-forwarded-for` (lo agrega el proxy del alojamiento). */
export function clientIpFrom(requestHeaders: Pick<Headers, "get"> | undefined | null): string {
  if (!requestHeaders) return "unknown";
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || requestHeaders.get("x-real-ip")?.trim() || "unknown";
}
