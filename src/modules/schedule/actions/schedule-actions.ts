"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { enqueueSlotSync, outsideHoursWarning } from "@/core/bookings";
import { businessHours, calendarExceptions, holidays, locations } from "@/core/db/schema";
import { HoursError, validateException, validateRanges } from "@/core/hours";
import { newId } from "@/core/ids";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import {
  calendarExceptionInput,
  dateSchema,
  dayHoursInput,
  holidayInput,
  idSchema,
  locationInput,
} from "../schemas";

const access = { kind: "staff", permission: "settings.manage" } as const;

/** Errores de reglas de horarios: se muestran tal cual, en español. */
function hoursError(error: unknown): never {
  if (error instanceof HoursError) throw new ActionError("invalid_hours", error.message);
  throw error;
}

/** Crea o edita los datos de una sede. */
export const saveLocationAction = defineAction({
  name: "schedule.saveLocation",
  invalidatesWebContent: true,
  access,
  input: locationInput,
  transactional: true,
  handler: async (input, { db, staff }) => {
    const values = {
      name: input.name,
      address: input.address,
      phone: input.phone,
      timezone: input.timezone,
      latitude: input.latitude,
      longitude: input.longitude,
      isActive: input.isActive,
    };
    if (!input.id) {
      const id = newId();
      await db.insert(locations).values({ id, ...values });
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: "location.created",
        entityType: "location",
        entityId: id,
        after: values,
      });
      await enqueueSlotSync(db, id);
      return { id };
    }
    const [before] = await db.select().from(locations).where(eq(locations.id, input.id)).limit(1);
    if (!before) throw new ActionError("not_found", "No encontramos esa sede.");
    await db.update(locations).set(values).where(eq(locations.id, input.id));
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "location.updated",
      entityType: "location",
      entityId: input.id,
      before: {
        name: before.name,
        address: before.address,
        phone: before.phone,
        timezone: before.timezone,
        isActive: before.isActive,
      },
      after: values,
    });
    // Una sede que se apaga deja de tener franjas (las que tienen reservas quedan fuera de horario).
    await enqueueSlotSync(db, input.id);
    return { id: input.id };
  },
});

/** Reemplaza los tramos de un día de la semana. Sin tramos, el día queda cerrado. */
export const saveDayHoursAction = defineAction({
  name: "schedule.saveDayHours",
  invalidatesWebContent: true,
  access,
  input: dayHoursInput,
  transactional: true,
  handler: async ({ locationId, weekday, ranges }, { db, staff }) => {
    let valid;
    try {
      valid = validateRanges(ranges);
    } catch (error) {
      hoursError(error);
    }
    const [location] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(eq(locations.id, locationId))
      .limit(1);
    if (!location) throw new ActionError("not_found", "No encontramos esa sede.");

    const before = await db
      .select({ opensAt: businessHours.opensAt, closesAt: businessHours.closesAt })
      .from(businessHours)
      .where(and(eq(businessHours.locationId, locationId), eq(businessHours.weekday, weekday)));
    await db
      .delete(businessHours)
      .where(and(eq(businessHours.locationId, locationId), eq(businessHours.weekday, weekday)));
    for (const range of valid ?? []) {
      await db.insert(businessHours).values({
        id: newId(),
        locationId,
        weekday,
        opensAt: range.opensAt,
        closesAt: range.closesAt,
      });
    }
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "business_hours.changed",
      entityType: "location",
      entityId: locationId,
      locationId,
      before: { weekday, ranges: before },
      after: { weekday, ranges: valid },
    });
    // Etapa 4 (RS2): las franjas siguen al horario; se regeneran en segundo plano y se avisa si hay
    // reservas que quedan afuera.
    await enqueueSlotSync(db, locationId);
    return { warning: await outsideHoursWarning(db, locationId) };
  },
});

/** Agrega o edita un feriado (fecha y nombre). La fecha es única. */
export const saveHolidayAction = defineAction({
  name: "schedule.saveHoliday",
  access,
  input: holidayInput,
  transactional: true,
  handler: async (input, { db, staff }) => {
    const [sameDate] = await db
      .select()
      .from(holidays)
      .where(eq(holidays.date, input.date))
      .limit(1);
    if (sameDate && sameDate.id !== input.id) {
      throw new ActionError("duplicate_date", "Ya hay un feriado cargado en esa fecha.");
    }
    if (!input.id) {
      const id = newId();
      await db.insert(holidays).values({ id, date: input.date, name: input.name });
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: "holiday.created",
        entityType: "holiday",
        entityId: id,
        after: { date: input.date, name: input.name },
      });
      await enqueueSlotSync(db);
      return { id };
    }
    const [before] = await db.select().from(holidays).where(eq(holidays.id, input.id)).limit(1);
    if (!before) throw new ActionError("not_found", "No encontramos ese feriado.");
    await db
      .update(holidays)
      .set({ date: input.date, name: input.name })
      .where(eq(holidays.id, input.id));
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "holiday.updated",
      entityType: "holiday",
      entityId: input.id,
      before: { date: before.date, name: before.name },
      after: { date: input.date, name: input.name },
    });
    await enqueueSlotSync(db);
    return { id: input.id };
  },
});

export const deleteHolidayAction = defineAction({
  name: "schedule.deleteHoliday",
  access,
  input: z.object({ id: idSchema }),
  transactional: true,
  handler: async ({ id }, { db, staff }) => {
    const [before] = await db.select().from(holidays).where(eq(holidays.id, id)).limit(1);
    if (!before) throw new ActionError("not_found", "No encontramos ese feriado.");
    await db.delete(holidays).where(eq(holidays.id, id));
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "holiday.deleted",
      entityType: "holiday",
      entityId: id,
      before: { date: before.date, name: before.name },
    });
    await enqueueSlotSync(db);
  },
});

/**
 * Define qué pasa en un día puntual de una sede: cerrado u horario especial. Un feriado con horario
 * propio es un feriado más una excepción de horario especial en esa fecha.
 */
export const saveCalendarExceptionAction = defineAction({
  name: "schedule.saveCalendarException",
  access,
  input: calendarExceptionInput,
  transactional: true,
  handler: async (input, { db, staff }) => {
    let range;
    try {
      range = validateException({
        type: input.type,
        opensAt: input.opensAt ?? null,
        closesAt: input.closesAt ?? null,
      });
    } catch (error) {
      hoursError(error);
    }
    const [location] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(eq(locations.id, input.locationId))
      .limit(1);
    if (!location) throw new ActionError("not_found", "No encontramos esa sede.");

    const [before] = await db
      .select()
      .from(calendarExceptions)
      .where(
        and(
          eq(calendarExceptions.locationId, input.locationId),
          eq(calendarExceptions.date, input.date),
        ),
      )
      .limit(1);
    const values = {
      type: input.type,
      opensAt: range?.opensAt ?? null,
      closesAt: range?.closesAt ?? null,
      description: input.description,
    };
    let id = before?.id;
    if (before) {
      await db.update(calendarExceptions).set(values).where(eq(calendarExceptions.id, before.id));
    } else {
      id = newId();
      await db
        .insert(calendarExceptions)
        .values({ id, locationId: input.locationId, date: input.date, ...values });
    }
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: before ? "calendar_exception.updated" : "calendar_exception.created",
      entityType: "calendar_exception",
      entityId: id,
      locationId: input.locationId,
      before: before
        ? {
            type: before.type,
            opensAt: before.opensAt,
            closesAt: before.closesAt,
            description: before.description,
          }
        : null,
      after: { date: input.date, ...values },
    });
    await enqueueSlotSync(db, input.locationId);
    const warning = await outsideHoursWarning(db, input.locationId, {
      from: input.date,
      to: input.date,
    });
    return { id: id!, warning };
  },
});

/** Vuelve a un día al horario habitual (borra su excepción). */
export const deleteCalendarExceptionAction = defineAction({
  name: "schedule.deleteCalendarException",
  access,
  input: z.object({ locationId: idSchema, date: dateSchema }),
  transactional: true,
  handler: async ({ locationId, date }, { db, staff }) => {
    const [before] = await db
      .select()
      .from(calendarExceptions)
      .where(and(eq(calendarExceptions.locationId, locationId), eq(calendarExceptions.date, date)))
      .limit(1);
    if (!before) return;
    await db.delete(calendarExceptions).where(eq(calendarExceptions.id, before.id));
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "calendar_exception.deleted",
      entityType: "calendar_exception",
      entityId: before.id,
      locationId,
      before: { date, type: before.type, opensAt: before.opensAt, closesAt: before.closesAt },
    });
    await enqueueSlotSync(db, locationId);
  },
});
