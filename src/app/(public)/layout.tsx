import { CustomerFrame } from "@/ui";

// Páginas del cliente. El nombre de la marca saldrá de la configuración (P7).
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <CustomerFrame brandName="Family Jump">{children}</CustomerFrame>;
}
