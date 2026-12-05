"use server";

import { z } from "zod";
import { jumpConfigInputSchema, saveJumpConfig } from "@/core/bookings";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Configuración de salto de un producto (plan de la etapa 4, paso RS1): la edita quien edita el
 * catálogo (`catalog.manage`), con el módulo `bookings` prendido. Cambia lo que ve la web.
 */
export const saveJumpConfigAction = defineAction({
  name: "bookings.jump.save",
  access: { kind: "staff", permission: "catalog.manage" },
  module: "bookings",
  transactional: true,
  invalidatesWebContent: true,
  input: z.object({ productId: z.string().length(26), config: jumpConfigInputSchema }),
  handler: ({ productId, config }, { db }) =>
    asAction(async () => ({ id: await saveJumpConfig(db, productId, config) })),
});
