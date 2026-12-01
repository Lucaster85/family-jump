"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getCaptcha } from "@/core/captcha";
import { getDb } from "@/core/db/client";
import { contactInquiries } from "@/core/db/schema";
import { withTransaction } from "@/core/db/transaction";
import { newId } from "@/core/ids";
import { isModuleEnabled } from "@/core/modules";
import { RATE_LIMITS } from "@/core/rate-limit";
import { getSetting } from "@/core/settings";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

const id = z.string().length(26);

const inquiryInput = z
  .object({
    name: z.string().trim().min(1, "Falta tu nombre").max(120, "El nombre es demasiado largo"),
    email: z.union([z.literal(""), z.email("El email no es válido").max(150)]).default(""),
    phone: z
      .string()
      .trim()
      .max(40, "El teléfono es demasiado largo")
      .refine(
        (value) => value === "" || (value.match(/\d/g)?.length ?? 0) >= 6,
        "El teléfono no es válido",
      )
      .default(""),
    message: z
      .string()
      .trim()
      .min(5, "Escribí tu consulta")
      .max(1000, "La consulta tiene como máximo 1000 caracteres"),
    /** Campo trampa: las personas no lo ven; los robots suelen completarlo. */
    website: z.string().max(200).default(""),
    captchaToken: z.string().max(2048).default(""),
  })
  .refine((value) => value.email !== "" || value.phone !== "", {
    message: "Dejanos un email o un teléfono para poder responderte",
    path: ["email"],
  });

/**
 * Consulta desde el formulario público de la web. Protegida con límite por IP, un campo trampa y la
 * protección de Cloudflare Turnstile validada **en el servidor** (sin ella, o con el módulo de la web
 * apagado, el formulario no existe). La validación externa se hace antes de abrir la transacción.
 */
export const submitInquiryAction = defineAction({
  name: "inquiries.submit",
  access: { kind: "public" },
  rateLimit: RATE_LIMITS.inquiry,
  input: inquiryInput,
  handler: async (input, { clientIp }) => {
    const captcha = getCaptcha();
    const siteKey = (await getSetting("platform.captcha")).turnstileSiteKey;
    if (!(await isModuleEnabled("cms")) || !captcha.enabled || !siteKey)
      throw new ActionError("unavailable", "El formulario no está disponible por ahora.");

    // Un robot que completó el campo trampa recibe el mismo "ok" que una persona, y no se guarda nada.
    if (input.website !== "") return { received: true };

    if (!(await captcha.verify(input.captchaToken, clientIp)))
      throw new ActionError(
        "captcha_failed",
        "No pudimos comprobar que sos una persona. Probá de nuevo.",
      );

    await withTransaction(
      async (tx) => {
        await tx.insert(contactInquiries).values({
          id: newId(),
          name: input.name,
          email: input.email || null,
          phone: input.phone || null,
          message: input.message,
        });
      },
      { db: getDb() },
    );
    return { received: true };
  },
});

const access = { kind: "staff", permission: "web.manage" } as const;
const notFound = () => new ActionError("not_found", "Esa consulta ya no existe.");

export const markInquiryReadAction = defineAction({
  name: "inquiries.markRead",
  access,
  input: z.object({ id, read: z.boolean() }),
  transactional: true,
  handler: async ({ id, read }, { db }) => {
    const [row] = await db
      .select({ id: contactInquiries.id })
      .from(contactInquiries)
      .where(eq(contactInquiries.id, id));
    if (!row) throw notFound();
    await db
      .update(contactInquiries)
      .set({ readAt: read ? new Date() : null })
      .where(eq(contactInquiries.id, id));
  },
});

/** Borra la consulta (tiene datos personales: se borra de verdad, no se archiva). */
export const deleteInquiryAction = defineAction({
  name: "inquiries.delete",
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    const [row] = await db
      .select({ id: contactInquiries.id })
      .from(contactInquiries)
      .where(eq(contactInquiries.id, id));
    if (!row) throw notFound();
    await db.delete(contactInquiries).where(eq(contactInquiries.id, id));
  },
});
