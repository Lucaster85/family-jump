import type { PermissionKey } from "../auth/permissions";

/**
 * Acciones que pueden pedir "PIN en el momento" o "autorización en el momento". Cada acción se
 * registra sola al definirse con `defineAction({ approval })`: el PERMISO que debe tener quien
 * aprueba sale de acá (del servidor), nunca de lo que mande el cliente.
 */
const registry = new Map<string, { permission: PermissionKey; mode: "always" | "if-lacking" }>();

export function registerApprovableAction(
  action: string,
  config: { permission: PermissionKey; mode: "always" | "if-lacking" },
): void {
  registry.set(action, config);
}

export function getApprovableAction(action: string) {
  return registry.get(action);
}

/** Solo para las pruebas. */
export function clearApprovableActions(): void {
  registry.clear();
}
