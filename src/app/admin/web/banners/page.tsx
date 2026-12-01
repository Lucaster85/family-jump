import { listBanners } from "@/modules/web/banners";
import { BannersManager } from "@/modules/web/components/banners-manager";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Banners de la web" };

export default async function BannersPage() {
  await requirePermission("web.manage");
  const db = getActionRuntime().getDb();
  const [{ items, timeZone }, media] = await Promise.all([listBanners(db), listMedia(db)]);
  return (
    <>
      <PageHeader
        title="Banners"
        description="Anunciá promociones arriba de la web, con fecha de comienzo y de final: aparecen y desaparecen solos."
        helpTopic="banners-promocionales"
      />
      <BannersManager items={items} media={media} timeZone={timeZone} />
    </>
  );
}
