import { emailAuthAvailable, OTP_EXPIRES_SECONDS } from "@/core/auth/config";
import { getLegalDocumentByKind, validityText } from "@/core/consents";
import { getDb, type DbExecutor } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { enabledModules } from "@/core/modules";
import { getSetting } from "@/core/settings";
import { fillTemplate, mergeFaq, publicFaq, type FaqSection, type SystemFaq } from "@/core/web";
import { loadFaqRows, syncSystemFaq } from "@/core/web/faq-store";
import { SYSTEM_FAQ, SYSTEM_FAQ_SECTIONS } from "@/content/faq";

/** Cada cuánto se vuelve a firmar el deslinde para saltar, en palabras (sale de su vigencia). */
async function consentValidityText(): Promise<string> {
  const document = await getLegalDocumentByKind(getDb(), "jump_waiver");
  return validityText(document?.validityDays ?? null);
}

/** Las preguntas nuestras que corresponde mostrar hoy, con los marcadores ya completados. */
export async function resolveSystemFaq(): Promise<SystemFaq[]> {
  const [identity, security, modules, bookings] = await Promise.all([
    getSetting("business.identity"),
    getSetting("business.security"),
    enabledModules(),
    getSetting("business.bookings"),
  ]);
  const values = {
    businessName: identity.name,
    passwordMinLength: String(security.passwordMinLength),
    otpMinutes: String(Math.round(OTP_EXPIRES_SECONDS / 60)),
    consentValidity: modules.includes("consents") ? await consentValidityText() : "",
    // Etapa 4: las respuestas de reservas leen la configuración (nunca dicen algo distinto).
    holdMinutes: String(bookings.holdMinutes),
    arrivalMinutes: String(bookings.defaultArrivalMinutes),
    reprogramHours: String(bookings.customerReprogramHoursBefore),
    webMaxPersons: String(bookings.webMaxPersons),
  };
  const emailAuth = emailAuthAvailable(getEnv());
  return SYSTEM_FAQ.filter(
    (faq) => (!faq.module || modules.includes(faq.module)) && (!faq.requiresEmailAuth || emailAuth),
  ).map((faq) => ({
    key: faq.key,
    section: faq.section,
    question: faq.question,
    answer: fillTemplate(faq.answer, values),
  }));
}

async function loadMerged(db: DbExecutor): Promise<FaqSection[]> {
  const [systemItems, rows] = await Promise.all([resolveSystemFaq(), loadFaqRows(db)]);
  return mergeFaq({
    systemSections: SYSTEM_FAQ_SECTIONS,
    systemItems,
    sections: rows.sections,
    items: rows.items,
  });
}

/** Lo que ve el público: solo visible, sin secciones vacías. No escribe nada en la base. */
export async function loadPublicFaq(db: DbExecutor = getDb()): Promise<FaqSection[]> {
  return publicFaq(await loadMerged(db));
}

/** Para la pantalla de edición: todo, incluso lo oculto. Antes crea las filas de lo nuevo del sistema. */
export async function loadAdminFaq(db: DbExecutor = getDb()): Promise<FaqSection[]> {
  await syncSystemFaq(db, SYSTEM_FAQ_SECTIONS, await resolveSystemFaq());
  return loadMerged(db);
}
