"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardList, CardText, CheckboxField, StatusBadge, Tabs, useToast } from "@/ui";
import { updateMyBookingParticipantsAction } from "../actions/portal-actions";

export interface MyBookingItem {
  code: string;
  whenText: string;
  products: string;
  persons: number;
  status: string;
  statusLabel: string;
}

const tone = (status: string) =>
  status === "confirmed" ? "success" : status === "pending_payment" ? "warning" : "neutral";

function BookingRow({ item }: { item: MyBookingItem }) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/cuenta/reservas/${item.code}`}
          className="mr-auto text-lg font-semibold underline-offset-4 hover:underline"
        >
          {item.whenText}
        </Link>
        <StatusBadge tone={tone(item.status)}>{item.statusLabel}</StatusBadge>
      </div>
      <CardText className="text-sm">
        {item.persons} {item.persons === 1 ? "persona" : "personas"}
        {item.products ? ` · ${item.products}` : ""}
      </CardText>
      {item.status === "pending_payment" ? (
        <Link
          href={`/reservar/listo/${item.code}`}
          className="self-start rounded-full bg-brand px-4 py-2 font-semibold text-brand-foreground"
        >
          Pagar
        </Link>
      ) : null}
    </Card>
  );
}

/** "Mis reservas" (RS9): próximas y anteriores, solo las del cliente de la sesión. */
export function MyBookings({
  upcoming,
  past,
}: {
  upcoming: MyBookingItem[];
  past: MyBookingItem[];
}) {
  const list = (items: MyBookingItem[], empty: string) => (
    <CardList
      items={items}
      getKey={(item) => item.code}
      empty={{
        title: empty,
        action: (
          <Link href="/reservar" className="font-semibold text-brand underline">
            Reservar
          </Link>
        ),
      }}
      renderItem={(item) => <BookingRow item={item} />}
    />
  );
  return (
    <Tabs
      items={[
        { value: "next", label: "Próximas", content: list(upcoming, "No tenés reservas próximas") },
        {
          value: "past",
          label: "Anteriores",
          content: list(past, "Todavía no tenés reservas anteriores"),
        },
      ]}
    />
  );
}

/** Cambiar quiénes saltan de una reserva propia que no empezó (solo chicos de su familia). */
export function MyParticipantsEditor({
  code,
  family,
  selected,
  persons,
}: {
  code: string;
  family: { id: string; name: string }[];
  selected: string[];
  persons: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [chosen, setChosen] = React.useState(selected);
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  async function save() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await updateMyBookingParticipantsAction({ code, participantIds: chosen });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Listo, guardamos quiénes saltan", "success");
    router.refresh();
  }
  return (
    <Card className="flex flex-col gap-2">
      <p className="text-lg font-semibold">¿Quiénes saltan?</p>
      {family.length === 0 ? (
        <CardText>
          Sumá a los chicos en{" "}
          <Link href="/cuenta/familia" className="font-semibold text-brand underline">
            Mi familia
          </Link>
          .
        </CardText>
      ) : (
        family.map((member) => (
          <CheckboxField
            key={member.id}
            id={`${uid}-${member.id}`}
            label={member.name}
            checked={chosen.includes(member.id)}
            onCheckedChange={(checked) =>
              setChosen((list) =>
                checked ? [...list, member.id] : list.filter((id) => id !== member.id),
              )
            }
          />
        ))
      )}
      <p className="text-sm text-muted-foreground">
        Es para {persons} {persons === 1 ? "persona" : "personas"}; los que no nombres los decís en
        recepción.
      </p>
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      {family.length ? (
        <div>
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
