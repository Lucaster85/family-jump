import { notFound } from "next/navigation";
import { getEnv } from "@/core/env";
import { MODULES } from "@/core/modules";
import { getSetting } from "@/core/settings";
import { PlatformForm } from "@/modules/settings/components/platform-form";
import { requirePermission } from "@/modules/_shared/guard";
import { PageHeader } from "@/ui";

export const metadata = { title: "Plataforma" };

/** Solo el superadmin: el admin del cliente no la ve, aunque tenga el permiso de configuración. */
export default async function PlatformPage() {
  const actor = await requirePermission("settings.manage");
  if (actor.staffMemberId || actor.method !== "password") notFound();
  const [modules, theme, captcha] = await Promise.all([
    getSetting("platform.modules"),
    getSetting("platform.theme"),
    getSetting("platform.captcha"),
  ]);
  return (
    <>
      <PageHeader title="Plataforma" description="Módulos prendidos y tema de esta instalación." />
      <PlatformForm
        modules={MODULES.map((m) => ({ key: m.key, name: m.name, description: m.description }))}
        enabled={modules}
        theme={theme}
        turnstileSiteKey={captcha.turnstileSiteKey}
        captchaSecretConfigured={Boolean(getEnv().TURNSTILE_SECRET_KEY)}
      />
    </>
  );
}
