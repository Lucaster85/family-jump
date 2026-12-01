import { getEnv } from "@/core/env";
import { getSetting } from "@/core/settings";
import { storageConfigured } from "@/core/providers/storage";
import { BusinessForms } from "@/modules/settings/components/business-forms";
import { requirePermission } from "@/modules/_shared/guard";
import { PageHeader } from "@/ui";

export const metadata = { title: "Datos y marca" };

export default async function BusinessSettingsPage() {
  await requirePermission("settings.manage");
  const env = getEnv();
  const [identity, brand, contact, social, web] = await Promise.all([
    getSetting("business.identity"),
    getSetting("business.brand"),
    getSetting("business.contact"),
    getSetting("business.social"),
    getSetting("business.web"),
  ]);
  const base = env.R2_PUBLIC_BASE_URL?.replace(/\/$/, "");
  return (
    <>
      <PageHeader
        title="Datos y marca"
        description="El nombre, el logo, los colores y el contacto del negocio."
        helpTopic="datos-y-marca-del-negocio"
      />
      <BusinessForms
        identity={identity}
        brand={{
          primary: brand.primary,
          secondary: brand.secondary,
          logoUrl: brand.logoKey && base ? `${base}/${brand.logoKey}` : null,
        }}
        contact={contact}
        social={social}
        web={web}
        logoUploadAvailable={storageConfigured(env)}
      />
    </>
  );
}
