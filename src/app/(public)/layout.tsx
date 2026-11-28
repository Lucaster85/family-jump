import { Suspense } from "react";
import { getBusinessName } from "@/modules/_shared/brand";
import { CustomerFrame, LoadingState } from "@/ui";

// Páginas del cliente. El nombre del negocio sale de la configuración.
async function Frame({ children }: { children: React.ReactNode }) {
  return (
    <CustomerFrame brandName={await getBusinessName()}>
      <Suspense fallback={<LoadingState />}>{children}</Suspense>
    </CustomerFrame>
  );
}

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingState />}>
      <Frame>{children}</Frame>
    </Suspense>
  );
}
