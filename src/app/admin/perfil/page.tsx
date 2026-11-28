import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { hasTwoFactor, needsTwoFactor } from "@/core/staff-auth";
import { staffMembers } from "@/core/db/schema";
import { ProfileForms } from "@/modules/staff-auth/components/profile-forms";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { getCurrentStaff } from "@/modules/staff-auth/server";
import { PageHeader } from "@/ui";

export const metadata = { title: "Mi perfil" };

/** Mi perfil (con ingreso personal): cambiar contraseña, fijar PIN y ver el segundo factor. */
export default async function ProfilePage() {
  const current = await getCurrentStaff();
  if (!current) redirect("/admin/ingresar");
  if (current.session.method === "pin") redirect("/admin/operador");
  const db = getActionRuntime().getDb();
  const [member] = current.session.staffMemberId
    ? await db
        .select({ pinHash: staffMembers.pinHash })
        .from(staffMembers)
        .where(eq(staffMembers.id, current.session.staffMemberId))
        .limit(1)
    : [];
  const userId = current.session.userId;
  return (
    <>
      <PageHeader
        title="Mi perfil"
        description={current.staffMemberName ?? undefined}
        helpTopic="entrar-al-sistema"
      />
      <ProfileForms
        canSetPin={Boolean(current.session.staffMemberId)}
        hasPin={Boolean(member?.pinHash)}
        hasTwoFactor={userId ? await hasTwoFactor(db, userId) : false}
        twoFactorRequired={needsTwoFactor({
          isSuperadmin: current.session.isSuperadmin,
          roleKey: current.roleKey,
        })}
      />
    </>
  );
}
