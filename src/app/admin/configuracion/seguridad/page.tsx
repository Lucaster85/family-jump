import { getSetting } from "@/core/settings";
import { SecurityForm } from "@/modules/settings/components/security-form";
import { requirePermission } from "@/modules/_shared/guard";
import { PageHeader } from "@/ui";

export const metadata = { title: "Seguridad" };

export default async function SecuritySettingsPage() {
  await requirePermission("settings.manage");
  return (
    <>
      <PageHeader
        title="Seguridad"
        description="PIN, bloqueos, sesiones y contraseñas."
        helpTopic="datos-y-marca-del-negocio"
      />
      <SecurityForm initial={await getSetting("business.security")} />
    </>
  );
}
