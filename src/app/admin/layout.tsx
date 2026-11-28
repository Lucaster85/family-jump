import { Suspense } from "react";
import { LoadingState } from "@/ui";

// El marco del sistema interno (AdminFrame) se suma cuando existe el ingreso del personal (P15).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingState />}>{children}</Suspense>;
}
