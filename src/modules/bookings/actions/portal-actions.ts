"use server";

import { z } from "zod";
import { updateMyBookingParticipants } from "@/core/bookings";
import { findMyCustomer } from "@/core/customers/portal";
import { ActionError } from "@/modules/_shared/errors";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * "Mis reservas" del portal (plan de la etapa 4, paso RS9): **pertenencia** (`14`, 2.1). Cada consulta y
 * cada cambio filtran por el cliente de la sesión; un código ajeno da "No encontramos esa reserva".
 */
export const updateMyBookingParticipantsAction = defineAction({
  name: "bookings.portal.participants",
  access: { kind: "customer" },
  transactional: true,
  input: z.object({
    code: z.string().trim().min(1).max(10),
    participantIds: z.array(z.string().length(26)).max(100),
  }),
  handler: ({ code, participantIds }, { db, actorId }) =>
    asAction(async () => {
      const customer = actorId ? await findMyCustomer(db, actorId) : null;
      if (!customer) throw new ActionError("booking_not_found", "No encontramos esa reserva.");
      await updateMyBookingParticipants(db, customer.id, code, participantIds);
    }),
});
