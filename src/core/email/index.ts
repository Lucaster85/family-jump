import { getEnv } from "../env";

export { sendEmail, type RelatedEntity } from "./send";
export { registerEmailJobHandler, brandFromSettings } from "./handler";
export { EMAIL_TEMPLATES, renderEmail, type EmailTemplateName } from "./templates";

/** `true` si hay un proveedor real de email. Lo que depende de un email se apaga si es `false` (D14). */
export function isEmailEnabled(env: { EMAIL_PROVIDER: "none" | "resend" } = getEnv()): boolean {
  return env.EMAIL_PROVIDER !== "none";
}
