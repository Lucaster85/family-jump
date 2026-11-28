/**
 * Dirección IP del pedido. Detrás del proxy del alojamiento, `x-forwarded-for` trae las direcciones
 * separadas por coma y **la última la agrega el proxy** (es la del que se conectó de verdad); las
 * anteriores las puede mandar el cliente y no son de fiar. Usar la primera permitiría escaparse de los
 * límites de pedidos por IP con solo inventar el encabezado.
 */
export function clientIpFrom(requestHeaders: Pick<Headers, "get"> | undefined | null): string {
  if (!requestHeaders) return "unknown";
  const entries =
    requestHeaders
      .get("x-forwarded-for")
      ?.split(",")
      .map((part) => part.trim())
      .filter(Boolean) ?? [];
  return entries.at(-1) || requestHeaders.get("x-real-ip")?.trim() || "unknown";
}
