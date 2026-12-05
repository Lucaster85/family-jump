import { listActiveLocations } from "@/core/catalog";
import { businessDate, nowUtc } from "@/core/dates";
import { businessTimeZone } from "@/core/hours";
import { addDays } from "@/core/pricing/week-map";
import { PriceTester } from "@/modules/catalog/components/price-tester";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Probar precios" };

export default async function PriceTesterPage() {
  await requirePermission("catalog.manage");
  const db = getActionRuntime().getDb();
  const [locations, timeZone] = await Promise.all([listActiveLocations(db), businessTimeZone(db)]);
  const tomorrow = addDays(businessDate(nowUtc(), timeZone), 1);
  return (
    <>
      <PageHeader
        title="Probar precios"
        description="Armá una compra de prueba y mirá qué precio y qué promociones se aplican."
        helpTopic="probar-precios-y-promociones"
      />
      <PriceTester locations={locations} defaultVisitAt={`${tomorrow}T11:00`} timeZone={timeZone} />
    </>
  );
}
