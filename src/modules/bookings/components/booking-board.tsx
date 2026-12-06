"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Card,
  CardList,
  CardText,
  CardTitle,
  DayNavigator,
  EmptyState,
  HeatGrid,
  LiveStatus,
  OccupancyBar,
  SearchBar,
  Select,
  StatusBadge,
  Tabs,
  ZoneSwatch,
  dayLabel,
  useDebouncedValue,
  useLiveQuery,
  type OccupancyStatus,
} from "@/ui";
import {
  getBoardDayAction,
  getBoardNowAction,
  getBoardWeekAction,
  searchBookingsAction,
} from "../actions/board-actions";

export interface BoardBooking {
  id: string;
  code: string;
  holder: string;
  persons: number;
  slotPersons?: number;
  products: string;
  status: string;
  statusLabel: string;
  balanceLabel: string;
  balanceState: string;
  startsAt: Date | string;
}

export interface BoardSlotView {
  id: string;
  time: string;
  range: string;
  capacity: number;
  blockedSeats: number;
  occupied: number;
  status: OccupancyStatus;
  blockReasons: string[];
  bookings: BoardBooking[];
}

export interface BoardDayView {
  date: string;
  zones: { id: string; name: string; color: string; slots: BoardSlotView[] }[];
}

const balanceTone = (state: string) =>
  state === "to_collect"
    ? "warning"
    : state === "to_refund"
      ? "danger"
      : state === "paid"
        ? "success"
        : "neutral";

/** Una reserva en una lista: código, responsable, personas, productos, estado y saldo. */
export function BookingCard({ booking, when }: { booking: BoardBooking; when?: string }) {
  return (
    <Link
      href={`/admin/reservas/${booking.code}`}
      className="block rounded-ui border border-border p-3 hover:bg-muted"
    >
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-mono text-base font-semibold">{booking.code}</span>
        <span className="mr-auto break-words">{booking.holder}</span>
        <StatusBadge tone={booking.status === "confirmed" ? "info" : "neutral"}>
          {booking.statusLabel}
        </StatusBadge>
      </div>
      <p className="text-sm text-muted-foreground">
        {when ? `${when} · ` : ""}
        {booking.slotPersons ?? booking.persons}{" "}
        {(booking.slotPersons ?? booking.persons) === 1 ? "persona" : "personas"}
        {booking.products ? ` · ${booking.products}` : ""}
      </p>
      <StatusBadge tone={balanceTone(booking.balanceState)} className="mt-1">
        {booking.balanceLabel}
      </StatusBadge>
    </Link>
  );
}

async function unwrap<T>(result: { ok: true; data: T } | { ok: false }): Promise<T | null> {
  return result.ok ? result.data : null;
}

/**
 * El tablero de reservas (plan de la etapa 4, paso RS5): **Ahora**, **Día** (por defecto) y **Semana**, en
 * vivo con la pieza única (`useLiveQuery`), y el buscador de reservas.
 */
export function BookingBoard({
  locationId,
  locations,
  today,
  initialDay,
  zones,
  canBlock,
  canCreate,
}: {
  locationId: string;
  locations: { id: string; name: string }[];
  today: string;
  initialDay: BoardDayView;
  zones: { id: string; name: string }[];
  canBlock: boolean;
  /** Con `bookings.create`: "Nueva reserva a esta hora" (RS6). */
  canCreate: boolean;
}) {
  const uid = React.useId();
  const router = useRouter();
  const [tab, setTab] = React.useState("day");
  const [date, setDate] = React.useState(today);
  const [query, setQuery] = React.useState("");
  const debounced = useDebouncedValue(query, 300);

  return (
    <div className="flex flex-col gap-4">
      {locations.length > 1 ? (
        <Select
          id={`${uid}-location`}
          label="Sede"
          options={locations.map((l) => ({ value: l.id, label: l.name }))}
          value={locationId}
          onChange={(event) => router.push(`/admin/reservas?sede=${event.target.value}`)}
        />
      ) : null}
      <SearchBar value={query} onChange={setQuery} placeholder="Buscar por código o cliente" />
      {debounced.trim().length >= 2 ? (
        <SearchResults query={debounced} />
      ) : (
        <Tabs
          value={tab}
          onValueChange={setTab}
          items={[
            { value: "now", label: "Ahora", content: <NowTab locationId={locationId} /> },
            {
              value: "day",
              label: "Día",
              content: (
                <DayTab
                  locationId={locationId}
                  date={date}
                  today={today}
                  onDate={setDate}
                  initial={date === initialDay.date ? initialDay : undefined}
                  canBlock={canBlock}
                  canCreate={canCreate}
                />
              ),
            },
            {
              value: "week",
              label: "Semana",
              content: (
                <WeekTab
                  locationId={locationId}
                  zones={zones}
                  date={date}
                  onPickDay={(day) => {
                    setDate(day);
                    setTab("day");
                  }}
                />
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

function SearchResults({ query }: { query: string }) {
  const [page, setPage] = React.useState(1);
  const key = `${query}|${page}`;
  const [state, setState] = React.useState<{
    key: string;
    error: boolean;
    items: BoardBooking[];
    pageCount: number;
  }>({ key: "", error: false, items: [], pageCount: 1 });
  React.useEffect(() => {
    let alive = true;
    void searchBookingsAction({ q: query, page }).then((result) => {
      if (!alive) return;
      if (!result.ok) setState({ key, error: true, items: [], pageCount: 1 });
      else
        setState({ key, error: false, items: result.data.items, pageCount: result.data.pageCount });
    });
    return () => {
      alive = false;
    };
  }, [query, page, key]);
  const loading = state.key !== key;
  return (
    <section aria-label="Reservas encontradas">
      <CardList
        items={state.items}
        loading={loading}
        error={state.error}
        getKey={(b) => b.id}
        empty={{
          title: "No encontramos reservas",
          description: "Probá con el código o con otro dato.",
        }}
        renderItem={(b) => (
          <BookingCard
            booking={b}
            when={`${dayLabel(new Date(b.startsAt).toISOString().slice(0, 10))}`}
          />
        )}
        page={page}
        pageCount={state.pageCount}
        onPageChange={setPage}
      />
    </section>
  );
}

function DayTab({
  locationId,
  date,
  today,
  onDate,
  initial,
  canBlock,
  canCreate,
}: {
  locationId: string;
  date: string;
  today: string;
  onDate: (date: string) => void;
  initial?: BoardDayView;
  canBlock: boolean;
  canCreate: boolean;
}) {
  const uid = React.useId();
  const live = useLiveQuery<BoardDayView>(
    async () => unwrap(await getBoardDayAction({ locationId, date })),
    { initial, key: `${locationId}|${date}` },
  );
  const day = live.data?.date === date ? live.data : undefined;
  const [zoneId, setZoneId] = React.useState<string>("");
  const [open, setOpen] = React.useState<{
    zone: string;
    zoneId: string;
    slot: BoardSlotView;
  } | null>(null);
  const shownZone = zoneId || day?.zones[0]?.id || "";
  return (
    <div className="flex flex-col gap-3">
      <LiveStatus updatedAt={live.updatedAt} offline={live.offline} />
      <DayNavigator id={`${uid}-date`} value={date} today={today} onChange={onDate} />
      {!day ? (
        <EmptyState title="Cargando el día…" />
      ) : day.zones.length === 0 ? (
        <EmptyState title="No hay zonas" description="Cargalas en Reservas → Zonas y aforo." />
      ) : (
        <>
          {day.zones.length > 1 ? (
            <Select
              id={`${uid}-zone`}
              label="Zona"
              className="md:hidden"
              options={day.zones.map((z) => ({ value: z.id, label: z.name }))}
              value={shownZone}
              onChange={(event) => setZoneId(event.target.value)}
            />
          ) : null}
          <div
            className="grid gap-4 md:grid-cols-[repeat(var(--cols),minmax(0,1fr))]"
            style={{ ["--cols" as string]: String(Math.min(day.zones.length, 3)) }}
          >
            {day.zones.map((zone) => (
              <section
                key={zone.id}
                aria-label={zone.name}
                className={`${zone.id === shownZone ? "flex" : "hidden md:flex"} min-w-0 flex-col gap-2`}
              >
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <ZoneSwatch color={zone.color} /> {zone.name}
                </h2>
                {zone.slots.length === 0 ? (
                  <EmptyState title="Sin turnos" description="Ese día está cerrado." />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {zone.slots.map((slot) => (
                      <li key={slot.id}>
                        <button
                          type="button"
                          aria-label={`Turno de ${slot.range} en ${zone.name}`}
                          onClick={() => setOpen({ zone: zone.name, zoneId: zone.id, slot })}
                          className="w-full rounded-ui border border-border bg-background p-3 text-left shadow-sm hover:bg-muted"
                        >
                          <p className="font-semibold">{slot.range}</p>
                          <OccupancyBar
                            occupied={slot.occupied}
                            capacity={slot.capacity}
                            blocked={slot.blockedSeats}
                            status={slot.status}
                          />
                          {slot.blockReasons.filter(Boolean).map((reason) => (
                            <p key={reason} className="text-sm text-muted-foreground">
                              Bloqueo: {reason}
                            </p>
                          ))}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </>
      )}
      <BottomSheet
        open={open !== null}
        onOpenChange={(value) => !value && setOpen(null)}
        title={open ? `${open.slot.range} · ${open.zone}` : "Turno"}
      >
        {open ? (
          <div className="flex flex-col gap-3">
            <OccupancyBar
              occupied={open.slot.occupied}
              capacity={open.slot.capacity}
              blocked={open.slot.blockedSeats}
              status={open.slot.status}
            />
            {open.slot.bookings.length === 0 ? (
              <p className="text-base text-muted-foreground">No hay reservas en este turno.</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Reservas del turno">
                {open.slot.bookings.map((booking) => (
                  <li key={booking.id}>
                    <BookingCard booking={booking} />
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              {canCreate ? (
                <Link
                  href={`/admin/reservas/nueva?sede=${locationId}&fecha=${date}&hora=${open.slot.time}`}
                  className="inline-flex min-h-11 items-center rounded-ui bg-brand px-4 font-medium text-brand-foreground"
                >
                  Nueva reserva a esta hora
                </Link>
              ) : null}
              {canBlock ? (
                <Link
                  href={`/admin/reservas/bloqueos?sede=${locationId}&fecha=${date}&desde=${open.slot.time}&zona=${open.zoneId}`}
                  className="inline-flex min-h-11 items-center rounded-ui border border-border px-4 font-medium hover:bg-muted"
                >
                  Bloquear
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}

interface WeekView {
  weekStart: string;
  days: {
    date: string;
    cells: { time: string; occupied: number; capacity: number; status: OccupancyStatus }[];
  }[];
}

function WeekTab({
  locationId,
  zones,
  date,
  onPickDay,
}: {
  locationId: string;
  zones: { id: string; name: string }[];
  date: string;
  onPickDay: (date: string) => void;
}) {
  const uid = React.useId();
  const [zoneId, setZoneId] = React.useState(zones[0]?.id ?? "");
  const live = useLiveQuery<WeekView>(
    async () => (zoneId ? unwrap(await getBoardWeekAction({ locationId, zoneId, date })) : null),
    { key: `${locationId}|${zoneId}|${date}` },
  );
  if (zones.length === 0)
    return <EmptyState title="No hay zonas" description="Cargalas en Reservas → Zonas y aforo." />;
  return (
    <div className="flex flex-col gap-3">
      <LiveStatus updatedAt={live.updatedAt} offline={live.offline} />
      <Select
        id={`${uid}-zone`}
        label="Zona"
        options={zones.map((z) => ({ value: z.id, label: z.name }))}
        value={zoneId}
        onChange={(event) => setZoneId(event.target.value)}
      />
      {live.data ? (
        <HeatGrid
          onPickDay={onPickDay}
          rows={live.data.days.map((day) => ({
            date: day.date,
            label: dayLabel(day.date),
            cells: day.cells.map((cell) => ({
              time: cell.time,
              status: cell.status,
              value: `${cell.occupied}/${cell.capacity}`,
            })),
          }))}
        />
      ) : (
        <EmptyState title="Cargando la semana…" />
      )}
    </div>
  );
}

interface NowView {
  zones: {
    id: string;
    name: string;
    color: string;
    current: NowSlot | null;
    next: NowSlot | null;
  }[];
}
interface NowSlot {
  id: string;
  time: string;
  range: string;
  occupied: number;
  capacity: number;
  blockedSeats: number;
  status: OccupancyStatus;
}

function NowTab({ locationId }: { locationId: string }) {
  const live = useLiveQuery<NowView>(async () => unwrap(await getBoardNowAction({ locationId })), {
    key: locationId,
  });
  return (
    <div className="flex flex-col gap-3">
      <LiveStatus updatedAt={live.updatedAt} offline={live.offline} />
      {!live.data ? (
        <EmptyState title="Cargando…" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {live.data.zones.map((zone) => (
            <Card key={zone.id} className="flex flex-col gap-3">
              <CardTitle className="flex items-center gap-2">
                <ZoneSwatch color={zone.color} /> {zone.name}
              </CardTitle>
              {[
                { label: "Ahora", slot: zone.current },
                { label: "Próximo", slot: zone.next },
              ].map(({ label, slot }) => (
                <div key={label} className="flex flex-col gap-1">
                  <CardText className="text-sm">
                    {label}
                    {slot ? ` · ${slot.range}` : ""}
                  </CardText>
                  {slot ? (
                    <>
                      <p className="text-3xl font-bold">
                        {slot.occupied} de {slot.capacity}
                      </p>
                      <OccupancyBar
                        occupied={slot.occupied}
                        capacity={slot.capacity}
                        blocked={slot.blockedSeats}
                        status={slot.status}
                      />
                    </>
                  ) : (
                    <p className="text-base text-muted-foreground">Sin turno.</p>
                  )}
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
