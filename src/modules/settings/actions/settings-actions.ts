"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { enqueueSlotSync } from "@/core/bookings/sync";
import { getDb, type Database } from "@/core/db/client";
import { withTransaction } from "@/core/db/transaction";
import { getSetting, setSetting, type SettingKey, type SettingValue } from "@/core/settings";
import { MODULE_KEYS } from "@/core/modules/modules";
import { getStorage, ImageError, storePublicImage } from "@/core/storage";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

const access = { kind: "staff", permission: "settings.manage" } as const;

/**
 * Todo cambio de configuración va por `setSetting` (valida contra el esquema de la clave), queda en la
 * auditoría con el antes y el después, y se ve en la app en el pedido siguiente: sin reconstruir ni reiniciar.
 */
async function change<K extends SettingKey>(
  tx: unknown,
  actor: { staffMemberId: string | null; userId: string | null; actorId: string },
  key: K,
  value: SettingValue<K>,
): Promise<void> {
  const before = await getSetting(key);
  try {
    await setSetting(key, value, actor.actorId, tx as Database);
  } catch (error) {
    throw new ActionError(
      "invalid_setting",
      error instanceof Error ? error.message : "El valor no es válido.",
    );
  }
  await audit(tx as never, {
    actor: auditActorOf(actor),
    action: "settings.changed",
    entityType: "setting",
    before: { key, value: before },
    after: { key, value },
  });
}

const text = (max: number) => z.string().trim().max(max);

export const saveIdentityAction = defineAction({
  name: "settings.saveIdentity",
  invalidatesWebContent: true,
  access,
  input: z.object({ name: text(100).min(1, "Falta el nombre") }),
  transactional: true,
  handler: async ({ name }, { db, staff }) => change(db, staff!, "business.identity", { name }),
});

export const saveBrandColorsAction = defineAction({
  name: "settings.saveBrandColors",
  invalidatesWebContent: true,
  access,
  input: z.object({ primary: z.string(), secondary: z.string() }),
  transactional: true,
  handler: async ({ primary, secondary }, { db, staff }) => {
    const current = await getSetting("business.brand");
    await change(db, staff!, "business.brand", { logoKey: current.logoKey, primary, secondary });
  },
});

/** Sube el logo: se valida por contenido, se re-codifica y va al espacio público. Queda la versión de 960 px. */
export const uploadLogoAction = defineAction({
  name: "settings.uploadLogo",
  invalidatesWebContent: true,
  access,
  input: z.object({ file: z.instanceof(File) }),
  handler: async ({ file }, { staff }) => {
    let stored;
    try {
      stored = await storePublicImage(getStorage(), Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      if (error instanceof ImageError) throw new ActionError(error.code, error.message);
      throw new ActionError(
        "storage_unavailable",
        "No se pudo guardar la imagen: el almacenamiento no está configurado.",
      );
    }
    const variant =
      stored.variants.find((v) => v.width === 960) ?? stored.variants[stored.variants.length - 1];
    const db = getDb();
    const current = await getSetting("business.brand");
    await withTransaction(
      (tx) => change(tx, staff!, "business.brand", { ...current, logoKey: variant.key }),
      { db },
    );
    return { url: variant.url };
  },
});

export const saveContactAction = defineAction({
  name: "settings.saveContact",
  invalidatesWebContent: true,
  access,
  input: z.object({
    phone: text(40),
    whatsapp: text(40),
    email: z.string().trim().max(150),
    address: text(200),
  }),
  transactional: true,
  handler: async (value, { db, staff }) => change(db, staff!, "business.contact", value),
});

export const saveSocialAction = defineAction({
  name: "settings.saveSocial",
  invalidatesWebContent: true,
  access,
  input: z.object({ instagram: text(150), facebook: text(150), tiktok: text(150) }),
  transactional: true,
  handler: async (value, { db, staff }) => change(db, staff!, "business.social", value),
});

export const saveWebAction = defineAction({
  name: "settings.saveWeb",
  invalidatesWebContent: true,
  access,
  input: z.object({
    bookingUrl: text(300),
    whatsappFloating: z.boolean(),
    footerNote: text(200),
  }),
  transactional: true,
  handler: async (value, { db, staff }) => change(db, staff!, "business.web", value),
});

/** Los valores de seguridad de D5: PIN, bloqueos, sesiones y contraseñas. */
export const saveSecurityAction = defineAction({
  name: "settings.saveSecurity",
  invalidatesWebContent: true,
  access,
  input: z.object({
    pinMinLength: z.number(),
    pinMaxLength: z.number(),
    pinMaxFailedAttempts: z.number(),
    pinLockMinutes: z.number(),
    stationMaxFailedAttempts: z.number(),
    stationWindowMinutes: z.number(),
    stationLockMinutes: z.number(),
    operatorIdleMinutes: z.number(),
    sessionHours: z.number(),
    sessionIdleMinutes: z.number(),
    passwordMinLength: z.number(),
  }),
  transactional: true,
  handler: async (value, { db, staff }) => change(db, staff!, "business.security", value),
});

/** Módulos prendidos y tema: SOLO el superadmin (el admin del cliente no puede, aunque tenga el permiso de configuración). */
export const savePlatformAction = defineAction({
  name: "settings.savePlatform",
  invalidatesWebContent: true,
  access,
  input: z.object({
    modules: z.array(z.string()).max(MODULE_KEYS.length),
    theme: z.string().trim().min(1).max(60),
    turnstileSiteKey: z.string().trim().max(100).optional(),
  }),
  transactional: true,
  handler: async ({ modules, theme, turnstileSiteKey }, { db, staff }) => {
    if (staff?.staffMemberId)
      throw new ActionError("superadmin_only", "Esta configuración es solo para el superadmin.");
    await change(db, staff!, "platform.modules", modules as SettingValue<"platform.modules">);
    await change(db, staff!, "platform.theme", theme);
    if (turnstileSiteKey !== undefined)
      await change(db, staff!, "platform.captcha", { turnstileSiteKey });
  },
});

/**
 * Reservas (etapa 4, sección 4.8 del plan): retención, horizonte, franja en curso, topes y avisos. Con
 * el módulo de reservas prendido. Cambiar el horizonte regenera las franjas de todas las sedes.
 */
export const saveBookingsSettingsAction = defineAction({
  name: "settings.saveBookings",
  invalidatesWebContent: true,
  access,
  module: "bookings",
  input: z.object({
    holdMinutes: z.number(),
    horizonDays: z.number(),
    receptionCurrentSlotMinutes: z.number(),
    webCurrentSlotMinutes: z.number(),
    webMaxPersons: z.number(),
    customerReprogramHoursBefore: z.number(),
    customerReprogramMax: z.number(),
    reminderHoursBefore: z.number(),
    defaultArrivalMinutes: z.number(),
  }),
  transactional: true,
  handler: async (value, { db, staff }) => {
    const before = await getSetting("business.bookings");
    await change(db, staff!, "business.bookings", value);
    if (before.horizonDays !== value.horizonDays) await enqueueSlotSync(db);
  },
});
