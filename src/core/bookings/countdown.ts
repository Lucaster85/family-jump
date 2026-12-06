/** "14:32" (minutos:segundos que quedan); "0:00" si ya venció. Para "Tenés 14:32 para pagar". */
export function formatCountdown(until: Date | string, now: Date | number = Date.now()): string {
  const end = typeof until === "string" ? Date.parse(until) : until.getTime();
  const left = Math.max(
    0,
    Math.floor((end - (typeof now === "number" ? now : now.getTime())) / 1000),
  );
  const minutes = Math.floor(left / 60);
  const seconds = left % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
