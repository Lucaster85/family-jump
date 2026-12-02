import { businessDate, nowUtc } from "@/core/dates";
import { loadFamily } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { familyConsentStatus } from "@/modules/consents/queries/portal";
import { businessTimeZone } from "@/core/hours";
import { PortalFamily } from "@/modules/customers/components/portal";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "Mi familia", robots: { index: false, follow: false } };

export default async function MyFamilyPage() {
  const { customer } = await requirePortalCustomer();
  const db = getDb();
  const timeZone = await businessTimeZone(db);
  const family = await loadFamily(db, customer.id, businessDate(nowUtc(), timeZone));
  const consent = (await isModuleEnabled("consents"))
    ? await familyConsentStatus(db, family, timeZone)
    : null;
  const badges = Object.fromEntries(
    (consent?.members ?? [])
      .filter((member) => member.badge)
      .map((member) => [member.participantId, member.badge!]),
  );
  return (
    <>
      <PageHeader
        title="Mi familia"
        description="Los chicos que vienen a saltar, cargados una sola vez."
      />
      <PortalFamily family={family} lastName={customer.lastName} badges={badges} />
    </>
  );
}
