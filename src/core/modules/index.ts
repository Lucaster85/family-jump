import { getSetting } from "../settings/service";
import { MODULES, MODULE_KEYS, isModuleKey, type ModuleKey } from "./modules";

export { MODULES, MODULE_KEYS, isModuleKey, type ModuleKey };

/** Módulos prendidos en esta instalación (los lee de `platform.modules`). */
export async function enabledModules(): Promise<ModuleKey[]> {
  return getSetting("platform.modules");
}

/** Indica si un módulo está prendido. Apagar un módulo oculta sus pantallas, menús y tareas. */
export async function isModuleEnabled(key: ModuleKey): Promise<boolean> {
  return (await enabledModules()).includes(key);
}
