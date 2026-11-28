"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import type { Database } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { enrollDevice, revokeDevice } from "@/core/staff-auth";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { setDeviceCookie } from "../cookies";

const id = z.string().length(26);

/**
 * Enrola ESTE dispositivo como un puesto del local (requiere ingreso con usuario y contraseña, porque
 * `devices.manage` no admite PIN). Deja en el navegador una credencial propia que JavaScript no puede leer.
 */
export const enrollDeviceAction = defineAction({
  name: "devices.enroll",
  access: { kind: "staff", permission: "devices.manage" },
  input: z.object({ name: z.string().trim().min(1, "Falta el nombre").max(80), locationId: id }),
  transactional: true,
  handler: async ({ name, locationId }, { db, staff }) => {
    let enrolled;
    try {
      enrolled = await enrollDevice(db as unknown as Database, getEnv().STAFF_SESSION_SECRET, {
        name,
        locationId,
      });
    } catch {
      throw new ActionError("not_found", "No encontramos esa sede.");
    }
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "device.enrolled",
      entityType: "enrolled_device",
      entityId: enrolled.id,
      locationId,
      after: { name },
    });
    await setDeviceCookie(enrolled.token);
    return { id: enrolled.id };
  },
});

/** Revoca un puesto: deja de funcionar y se cortan sus sesiones. */
export const revokeDeviceAction = defineAction({
  name: "devices.revoke",
  access: { kind: "staff", permission: "devices.manage" },
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id: deviceId }, { db, staff }) => {
    const revoked = await revokeDevice(db as unknown as Database, deviceId, staff?.actorId ?? null);
    if (!revoked)
      throw new ActionError("not_found", "No encontramos ese puesto o ya estaba revocado.");
    await audit(db as never, {
      actor: auditActorOf(staff!),
      action: "device.revoked",
      entityType: "enrolled_device",
      entityId: deviceId,
    });
  },
});
