import { getEnv } from "@/core/env";
import { storageConfigured } from "@/core/providers/storage";
import { listMedia } from "@/modules/web/media";
import { MediaLibrary } from "@/modules/web/components/media-library";
import { requirePermission } from "@/modules/_shared/guard";
import { PageHeader } from "@/ui";

export const metadata = { title: "Medios de la web" };

export default async function MediaPage() {
  await requirePermission("media.manage");
  const items = await listMedia();
  return (
    <>
      <PageHeader
        title="Fotos y videos"
        description="La biblioteca de la web: subí fotos, agregá videos y elegí después dónde se usan."
        helpTopic="subir-fotos-y-videos"
      />
      <MediaLibrary items={items} uploadAvailable={storageConfigured(getEnv())} />
    </>
  );
}
