import { Suspense } from "react";
import { getPublicSite } from "@/modules/web/public-site";
import { LoadingState, PublicFrame } from "@/ui";

// Web pública y páginas del cliente. Todo lo que se muestra sale de la configuración del negocio.
async function Frame({ children }: { children: React.ReactNode }) {
  return <PublicFrame data={await getPublicSite()}>{children}</PublicFrame>;
}

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingState />}>
      <Frame>{children}</Frame>
    </Suspense>
  );
}
