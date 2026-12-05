import Decimal from "decimal.js";
import { addMoney, toDbMoney } from "../money";

/**
 * Combos y paquetes (plan de la etapa 3, sección 4.4): qué se eligió en cada grupo, qué cantidades salen
 * y cuánto suman los recargos. Función pura: no lee la base.
 *
 * - **Cantidades:** `per_unit` × unidades del combo; `per_person` × personas; `per_event` × 1.
 * - **Recargos:** los `per_unit` y `per_person` se suman al **precio por unidad** de la línea (por
 *   persona en un paquete); los `per_event` se suman **una vez** a la línea como extra, sin promociones.
 */

export type QuantityBasis = "per_unit" | "per_person" | "per_event";

export interface BundleOptionData {
  id: string;
  productId: string;
  productVariantId: string | null;
  /** Texto con hasta tres decimales ("1.000"). */
  quantity: string;
  quantityBasis: QuantityBasis;
  /** Texto con dos decimales ("1500.00"). */
  surcharge: string;
  isDefault: boolean;
  archived?: boolean;
}

export interface BundleGroupData {
  id: string;
  name: string;
  minChoices: number;
  maxChoices: number;
  archived?: boolean;
  options: BundleOptionData[];
}

export interface BundleComponent {
  productId: string;
  productVariantId: string | null;
  /** Texto con tres decimales. */
  quantity: string;
}

export interface BundleSelectionResult {
  /** Se suma al precio por unidad (o por persona) de la línea. */
  unitSurcharge: string;
  /** Se suma una vez a la línea, sin promociones. */
  eventSurcharge: string;
  components: BundleComponent[];
}

export class BundleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BundleError";
  }
}

const quantityText = (value: Decimal) => value.toDecimalPlaces(3).toFixed(3);

export function resolveBundleSelection(input: {
  groups: readonly BundleGroupData[];
  /** Lo elegido por grupo (identificadores de opciones). Sin elección para un grupo: sus opciones por defecto. */
  selections?: Readonly<Record<string, readonly string[]>>;
  /** Unidades del combo (para `per_unit`). */
  units?: number;
  /** Personas del paquete (para `per_person`). */
  persons?: number;
}): BundleSelectionResult {
  const units = input.units ?? 1;
  const persons = input.persons ?? 1;
  const selections = input.selections ?? {};
  const groups = input.groups.filter((group) => !group.archived);

  for (const groupId of Object.keys(selections))
    if (!groups.some((group) => group.id === groupId))
      throw new BundleError("unknown_group", "Una de las elecciones no es de este producto.");

  let unitSurcharge = "0.00";
  let eventSurcharge = "0.00";
  const components: BundleComponent[] = [];

  for (const group of groups) {
    const options = group.options.filter((option) => !option.archived);
    const chosenIds = selections[group.id] ?? options.filter((o) => o.isDefault).map((o) => o.id);
    if (new Set(chosenIds).size !== chosenIds.length)
      throw new BundleError("repeated_option", `En «${group.name}» hay una opción repetida.`);
    const chosen = chosenIds.map((optionId) => {
      const option = options.find((o) => o.id === optionId);
      if (!option)
        throw new BundleError("unknown_option", `Una opción de «${group.name}» ya no está.`);
      return option;
    });
    if (chosen.length < group.minChoices)
      throw new BundleError("missing_choice", `Falta elegir ${group.name}.`);
    if (chosen.length > group.maxChoices)
      throw new BundleError(
        "too_many_choices",
        `En «${group.name}» se elige ${group.maxChoices === 1 ? "una opción" : `hasta ${group.maxChoices}`}.`,
      );

    for (const option of chosen) {
      const factor =
        option.quantityBasis === "per_unit"
          ? units
          : option.quantityBasis === "per_person"
            ? persons
            : 1;
      components.push({
        productId: option.productId,
        productVariantId: option.productVariantId,
        quantity: quantityText(new Decimal(option.quantity).times(factor)),
      });
      if (option.quantityBasis === "per_event")
        eventSurcharge = addMoney(eventSurcharge, option.surcharge).toFixed(2);
      else unitSurcharge = addMoney(unitSurcharge, option.surcharge).toFixed(2);
    }
  }
  return {
    unitSurcharge: toDbMoney(unitSurcharge),
    eventSurcharge: toDbMoney(eventSurcharge),
    components,
  };
}
