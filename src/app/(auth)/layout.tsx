import { Suspense } from "react";
import { LoadingState } from "@/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingState />}>{children}</Suspense>;
}
