import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getEnv } from "@/core/env";
import { UiShowcase } from "./showcase";

// Página de muestra de los componentes (/admin/_ui). Solo existe en desarrollo local.
export default async function UiPage() {
  await connection();
  if (getEnv().APP_ENV !== "local") notFound();
  return <UiShowcase />;
}
