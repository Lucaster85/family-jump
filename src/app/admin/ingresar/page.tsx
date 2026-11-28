import { connection } from "next/server";
import { getBusinessName } from "@/modules/_shared/brand";
import { AuthFrame } from "@/ui";
import { StaffLoginFlow } from "@/modules/staff-auth/components/staff-login-flow";
import { getSecurityConfig } from "@/modules/staff-auth/server";

export const metadata = { title: "Ingresar al sistema" };

/** Ingreso del personal con usuario y contraseña. Sin botón de Google: una cuenta de cliente nunca da acceso interno. */
export default async function StaffLoginPage() {
  await connection(); // se arma en cada pedido: lee la configuración de seguridad
  const security = await getSecurityConfig();
  return (
    <AuthFrame title="Ingresar al sistema" brandName={await getBusinessName()}>
      <StaffLoginFlow defaultPasswordMin={security.passwordMinLength} />
    </AuthFrame>
  );
}
