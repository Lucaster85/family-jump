import { availableProductTypes, type ProductScope } from "@/core/catalog";
import { getActionRuntime } from "@/modules/_shared/runtime";

/**
 * Qué tipos de producto existen con los módulos prendidos (R1) y si se pueden usar fotos (`cms`, R20).
 * Lo usan las acciones y las pantallas del catálogo: un tipo apagado no se lista, no se crea y no se edita.
 */
export async function productScope(): Promise<ProductScope> {
  const context = getActionRuntime().getAuthContext(null);
  const isEnabled = (key: Parameters<typeof context.isModuleEnabled>[0]) =>
    context.isModuleEnabled(key);
  const [types, cms] = await Promise.all([availableProductTypes(isEnabled), isEnabled("cms")]);
  return { types, cms };
}
