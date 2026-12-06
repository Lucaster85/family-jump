"use server";

import { z } from "zod";
import { getBoardDay, getBoardNow, getBoardWeek, searchBookings } from "@/core/bookings";
import { isValidDateOnly } from "@/core/dates";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Consultas del tablero de reservas (plan de la etapa 4, paso RS5): de solo lectura, `bookings.view`
 * (módulo `bookings`, permitidas en un puesto con PIN) y de una sede en la que trabaja quien consulta.
 * Cada una devuelve el estado completo de lo que muestra.
 */

const id = z.string().length(26);
const date = z.string().refine(isValidDateOnly, "La fecha no es válida");
const view = (input: { locationId: string }) => input.locationId;

export const getBoardDayAction = defineAction({
  name: "bookings.board.day",
  access: { kind: "staff", permission: "bookings.view", locationId: view },
  input: z.object({ locationId: id, date }),
  handler: ({ locationId, date }, { db }) => asAction(() => getBoardDay(db, { locationId, date })),
});

export const getBoardWeekAction = defineAction({
  name: "bookings.board.week",
  access: { kind: "staff", permission: "bookings.view", locationId: view },
  input: z.object({ locationId: id, zoneId: id, date }),
  handler: (input, { db }) => asAction(() => getBoardWeek(db, input)),
});

export const getBoardNowAction = defineAction({
  name: "bookings.board.now",
  access: { kind: "staff", permission: "bookings.view", locationId: view },
  input: z.object({ locationId: id }),
  handler: ({ locationId }, { db }) => asAction(() => getBoardNow(db, { locationId })),
});

export const searchBookingsAction = defineAction({
  name: "bookings.search",
  access: { kind: "staff", permission: "bookings.view" },
  input: z.object({
    q: z.string().trim().max(100),
    page: z.number().int().min(1).max(500).default(1),
  }),
  handler: ({ q, page }, { db, session }) =>
    asAction(() =>
      searchBookings(db, {
        q,
        page,
        // Solo las reservas de las sedes de quien busca (el superadmin, todas).
        locationIds: session?.isSuperadmin ? null : (session?.locationIds ?? []),
      }),
    ),
});
