import { bookableCatalog, locationTimeZone } from "@/core/bookings";
import { listActiveLocations } from "@/core/catalog";
import { businessDate, fromLocalInput, isValidDateOnly, nowUtc } from "@/core/dates";
import { ReceptionForm } from "@/modules/bookings/components/reception-form";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Nueva reserva" };

/** Carga rápida en recepción (plan de la etapa 4, paso RS6). `bookings.create`. */
export default async function NewBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ sede?: string; fecha?: string; hora?: string }>;
}) {
  await requirePermission("bookings.create");
  const { sede, fecha, hora } = await searchParams;
  const runtime = getActionRuntime();
  const db = runtime.getDb();
  const session = await runtime.getStaffSession();
  const all = await listActiveLocations(db);
  const locations = session?.isSuperadmin
    ? all
    : all.filter((l) => session?.locationIds.includes(l.id));
  const location = locations.find((l) => l.id === sede) ?? locations[0];
  const header = (
    <PageHeader
      title="Nueva reserva"
      description="Cliente, qué, cuándo y quiénes. El total lo calcula el sistema."
      helpTopic="cargar-una-reserva-en-recepcion"
    />
  );
  if (!location)
    return (
      <>
        {header}
        <EmptyState title="No tenés una sede asignada" />
      </>
    );
  const timeZone = await locationTimeZone(db, location.id);
  const today = businessDate(nowUtc(), timeZone);
  const date = fecha && isValidDateOnly(fecha) ? fecha : today;
  const startsAt =
    hora && /^\d{2}:00$/.test(hora)
      ? fromLocalInput(`${date}T${hora}`, timeZone).toISOString()
      : null;
  const { jumps, extras } = await bookableCatalog(db, "pos");
  return (
    <>
      {header}
      <ReceptionForm
        locationId={location.id}
        today={today}
        initialDate={date}
        initialStartsAt={startsAt}
        jumps={jumps.map((p) => ({ id: p.id, name: p.name, basePrice: p.basePrice, variants: [] }))}
        extras={extras.map((p) => ({
          id: p.id,
          name: p.name,
          basePrice: p.basePrice,
          variants: p.variants.map((v) => ({ id: v.id, name: v.name })),
        }))}
      />
    </>
  );
}
