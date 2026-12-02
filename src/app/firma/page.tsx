import { connection } from "next/server";
import { loadSigningView, verifySigningPass } from "@/core/consents";
import { nowUtc } from "@/core/dates";
import { getDb } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { TabletSigning } from "@/modules/consents/components/tablet-signing";
import { readSigningCookie } from "@/modules/consents/signing-cookie";
import { getBusinessName } from "@/modules/_shared/brand";
import { getCurrentDevice } from "@/modules/staff-auth/server";
import { KioskFrame } from "@/ui";

export const metadata = { title: "Firma", robots: { index: false, follow: false } };

/**
 * Pantalla cerrada de la tablet (K13): sin menú ni enlaces al sistema. Solo sirve en un puesto enrolado
 * y con el pase de firma que inició recepción en ESE puesto.
 */
export default async function SigningPage() {
  await connection();
  const [brandName, device] = await Promise.all([getBusinessName(), getCurrentDevice()]);
  const pass = verifySigningPass(
    getEnv().STAFF_SESSION_SECRET,
    await readSigningCookie(),
    device?.id,
    nowUtc(),
  );
  const view = pass ? await loadSigningView(getDb(), pass) : null;
  return (
    <KioskFrame brandName={brandName}>
      <TabletSigning view={view} isStation={Boolean(device)} />
    </KioskFrame>
  );
}
