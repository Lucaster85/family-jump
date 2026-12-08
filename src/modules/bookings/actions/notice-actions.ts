"use server";

import { z } from "zod";
import { findBookingByCode, logWhatsappNotice, BookingError } from "@/core/bookings";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Avisos a mano (plan de la etapa 4, paso RS11). El enlace de WhatsApp lo arma el servidor al mostrar la
 * pantalla; esta acción solo deja registrado que alguien lo abrió. `bookings.view`, de una sede propia.
 */
export const logWhatsappNoticeAction = defineAction({
  name: "bookings.notice.whatsapp",
  access: { kind: "staff", permission: "bookings.view" },
  transactional: true,
  input: z.object({ code: z.string().trim().min(1).max(10) }),
  handler: ({ code }, { db, session }) =>
    asAction(async () => {
      const booking = await findBookingByCode(
        db,
        code,
        session?.isSuperadmin ? null : (session?.locationIds ?? []),
      );
      if (!booking) throw new BookingError("booking_not_found", "No encontramos esa reserva.");
      await logWhatsappNotice(db, booking.id);
    }),
});
