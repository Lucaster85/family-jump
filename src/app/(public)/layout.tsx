import { Suspense } from "react";
import { CustomerFrame, LoadingState } from "@/ui";

// Páginas del cliente. El nombre de la marca saldrá de la configuración (P17).
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <CustomerFrame brandName="Family Jump">
      <Suspense fallback={<LoadingState />}>{children}</Suspense>
    </CustomerFrame>
  );
}
