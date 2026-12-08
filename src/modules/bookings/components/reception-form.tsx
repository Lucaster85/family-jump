"use client";

import Link from "next/link";
import * as React from "react";
import { formatMoney } from "@/core/money";
import { NewCustomerForm } from "@/modules/customers/components/new-customer-form";
import { searchCustomersAction } from "@/modules/customers/actions/customer-actions";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  DayNavigator,
  EmptyState,
  FoldSection,
  LookupSelect,
  QuantityStepper,
  Select,
  SlotPicker,
  StatusBadge,
  TextField,
  type LookupItem,
  type SlotOption,
} from "@/ui";
import { ApprovalDialog } from "@/modules/staff-auth/components/approval-dialog";
import { DiscountSheet, type DiscountDraft } from "./discount-sheet";
import {
  createReceptionBookingAction,
  getBookingFamilyAction,
  getReceptionAvailabilityAction,
  quoteReceptionBookingAction,
} from "../actions/reception-actions";

export interface ReceptionProduct {
  id: string;
  name: string;
  basePrice: string;
  variants: { id: string; name: string }[];
}

interface FamilyMember {
  id: string;
  name: string;
  firstName: string;
  age: number | null;
  consent: { text: string; tone: "success" | "warning" | "danger" } | null;
}

interface Quote {
  lines: {
    name: string;
    variantName: string | null;
    quantity: number;
    unitPrice: string;
    priceSource: string;
    discounts: { label: string; amount: string }[];
    total: string;
  }[];
  listTotal: string;
  discountTotal: string;
  total: string;
  persons: number;
  ageWarnings: string[];
  effectivePercents: number[];
  needsAuthorization: boolean;
}

const lineKey = (productId: string, variantId: string | null) => `${productId}|${variantId ?? ""}`;

async function searchCustomers(query: string, limit: number): Promise<LookupItem[] | null> {
  const result = await searchCustomersAction({ query, limit });
  return result.ok ? result.data : null;
}

/**
 * Cargar una reserva en recepción (plan de la etapa 4, paso RS6): un solo formulario de arriba hacia abajo:
 * cliente, qué, cuándo, quiénes y el resumen del servidor con "Confirmar reserva".
 */
export function ReceptionForm({
  locationId,
  today,
  initialDate,
  initialStartsAt,
  jumps,
  extras,
}: {
  locationId: string;
  today: string;
  initialDate: string;
  initialStartsAt: string | null;
  jumps: ReceptionProduct[];
  extras: ReceptionProduct[];
}) {
  const uid = React.useId();
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  const [customer, setCustomer] = React.useState<{ id: string; name: string } | null>(null);
  const [noData, setNoData] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [family, setFamily] = React.useState<FamilyMember[]>([]);
  const [quantities, setQuantities] = React.useState<Record<string, number>>({});
  const [date, setDate] = React.useState(initialDate);
  const [startsAt, setStartsAt] = React.useState<string | null>(initialStartsAt);
  const [hours, setHours] = React.useState<SlotOption[] | null>(null);
  const [chosen, setChosen] = React.useState<string[]>([]);
  const [quote, setQuote] = React.useState<Quote | null>(null);
  const [acceptAge, setAcceptAge] = React.useState(false);
  const [channel, setChannel] = React.useState<"reception" | "phone">("reception");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const [done, setDone] = React.useState<{ code: string; balanceLabel: string } | null>(null);
  const [discounts, setDiscounts] = React.useState<DiscountDraft[]>([]);
  const [discounting, setDiscounting] = React.useState(false);
  const [approving, setApproving] = React.useState(false);

  const lines = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([key, quantity]) => {
      const [productId, variantId] = key.split("|");
      return { productId, variantId: variantId || null, quantity };
    });
  const hasJump = lines.some((line) => jumps.some((j) => j.id === line.productId));
  const linesKey = JSON.stringify(lines);

  // Horas del día para lo elegido (canal del local).
  React.useEffect(() => {
    if (!hasJump) return;
    let alive = true;
    void getReceptionAvailabilityAction({ locationId, date, lines: JSON.parse(linesKey) }).then(
      (result) => {
        if (!alive) return;
        if (!result.ok) {
          setHours([]);
          setError(result.message);
          return;
        }
        setError(undefined);
        setHours(result.data);
      },
    );
    return () => {
      alive = false;
    };
  }, [locationId, date, linesKey, hasJump]);

  // El resumen del servidor (precio, promos y avisos de edad).
  const chosenKey = chosen.join(",");
  const discountsKey = JSON.stringify(discounts);
  React.useEffect(() => {
    if (!hasJump || !startsAt) return;
    let alive = true;
    void quoteReceptionBookingAction({
      locationId,
      startsAt,
      lines: JSON.parse(linesKey),
      customerId: customer?.id ?? null,
      participantIds: chosenKey ? chosenKey.split(",") : [],
      discounts: JSON.parse(discountsKey),
    }).then((result) => {
      if (!alive) return;
      if (!result.ok) {
        setQuote(null);
        setError(result.message);
        return;
      }
      setError(undefined);
      setQuote(result.data);
    });
    return () => {
      alive = false;
    };
  }, [locationId, startsAt, linesKey, hasJump, customer?.id, chosenKey, discountsKey]);

  async function pickCustomer(next: { id: string; name: string } | null) {
    setCustomer(next);
    setNoData(false);
    setChosen([]);
    setFamily([]);
    if (!next) return;
    const result = await getBookingFamilyAction({ customerId: next.id });
    if (result.ok) setFamily(result.data);
  }

  const payload = () => ({
    locationId,
    channel,
    customerId: customer?.id ?? null,
    startsAt: startsAt ?? "",
    lines,
    participantIds: chosen,
    notes: notes || null,
    discounts,
  });

  async function confirm(approvalToken?: string) {
    if (pending || !startsAt) return;
    setPending(true);
    setError(undefined);
    const result = await createReceptionBookingAction(payload(), {
      idempotencyKey,
      approvalToken,
    });
    setPending(false);
    if (!result.ok) {
      // Un descuento por encima del tope: lo autoriza con su PIN alguien con un tope mayor.
      if (result.code === "approval_required") return setApproving(true);
      return setError(result.message);
    }
    setApproving(false);
    setDone(result.data);
  }

  if (done)
    return (
      <Card className="flex flex-col items-center gap-3 text-center">
        <CardText>Reserva confirmada</CardText>
        <p
          className="font-mono text-4xl font-bold tracking-widest"
          aria-label="Código de la reserva"
        >
          {done.code}
        </p>
        <p className="text-xl font-semibold">{done.balanceLabel}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link
            href={`/admin/reservas/${done.code}`}
            className="inline-flex min-h-11 items-center rounded-ui bg-brand px-4 font-medium text-brand-foreground"
          >
            Ver la reserva
          </Link>
          <Link
            href="/admin/reservas"
            className="inline-flex min-h-11 items-center rounded-ui border border-border px-4 font-medium"
          >
            Volver al tablero
          </Link>
        </div>
      </Card>
    );

  const unnamed = quote ? Math.max(0, quote.persons - chosen.length) : 0;
  const needsAgeOk = (quote?.ageWarnings.length ?? 0) > 0 && !acceptAge;
  const holderReady = customer !== null || noData;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-label="Cliente">
        <h2 className="text-lg font-semibold">1. Cliente</h2>
        {noData ? (
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge>Sin datos</StatusBadge>
            <Button variant="ghost" onClick={() => setNoData(false)}>
              Buscar un cliente
            </Button>
          </div>
        ) : (
          <>
            <LookupSelect
              id={`${uid}-customer`}
              label="Buscar por documento, teléfono, email o nombre"
              search={searchCustomers}
              value={customer?.id ?? null}
              initialLabel={customer?.name}
              placeholder="Buscar cliente"
              onChange={(value, item) =>
                void pickCustomer(value && item ? { id: value, name: item.name } : null)
              }
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setCreating(true)}>
                Cliente nuevo
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  void pickCustomer(null);
                  setNoData(true);
                }}
              >
                Sin datos
              </Button>
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Qué">
        <h2 className="text-lg font-semibold">2. Qué</h2>
        {jumps.length === 0 ? (
          <EmptyState
            title="No hay saltos para vender"
            description="Configurá los saltos (pestaña Salto del producto) y que se vendan en el local."
          />
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {jumps.map((product) => (
              <li key={product.id}>
                <Card className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <CardTitle className="break-words text-base">{product.name}</CardTitle>
                    <CardText className="text-sm">{formatMoney(product.basePrice)}</CardText>
                  </div>
                  <QuantityStepper
                    label={product.name}
                    value={quantities[lineKey(product.id, null)] ?? 0}
                    onChange={(value) =>
                      setQuantities((q) => ({ ...q, [lineKey(product.id, null)]: value }))
                    }
                  />
                </Card>
              </li>
            ))}
          </ul>
        )}
        {extras.length ? (
          <FoldSection title="Medias y otros" defaultOpen>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {extras.flatMap((product) =>
                (product.variants.length ? product.variants : [{ id: "", name: "" }]).map(
                  (variant) => {
                    const key = lineKey(product.id, variant.id || null);
                    const name = variant.name ? `${product.name} ${variant.name}` : product.name;
                    return (
                      <li key={key}>
                        <Card className="flex items-center justify-between gap-2 p-3">
                          <CardTitle className="min-w-0 break-words text-base">{name}</CardTitle>
                          <QuantityStepper
                            label={name}
                            value={quantities[key] ?? 0}
                            onChange={(value) => setQuantities((q) => ({ ...q, [key]: value }))}
                          />
                        </Card>
                      </li>
                    );
                  },
                ),
              )}
            </ul>
          </FoldSection>
        ) : null}
      </section>

      <section className="flex flex-col gap-3" aria-label="Cuándo">
        <h2 className="text-lg font-semibold">3. Cuándo</h2>
        <DayNavigator
          id={`${uid}-date`}
          value={date}
          today={today}
          onChange={(next) => {
            setDate(next);
            setStartsAt(null);
          }}
        />
        {!hasJump ? (
          <p className="text-base text-muted-foreground">Elegí primero qué saltan.</p>
        ) : hours === null ? (
          <p className="text-base text-muted-foreground">Cargando las horas…</p>
        ) : (
          <SlotPicker options={hours} value={startsAt} onChange={setStartsAt} />
        )}
      </section>

      {customer ? (
        <FoldSection title={`4. Quiénes saltan${chosen.length ? ` (${chosen.length})` : ""}`}>
          {family.length === 0 ? (
            <p className="text-base text-muted-foreground">No tiene chicos cargados.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {family.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-2">
                  <CheckboxField
                    id={`${uid}-p-${member.id}`}
                    label={`${member.name}${member.age !== null ? ` · ${member.age} años` : ""}`}
                    checked={chosen.includes(member.id)}
                    onCheckedChange={(checked) =>
                      setChosen((list) =>
                        checked ? [...list, member.id] : list.filter((p) => p !== member.id),
                      )
                    }
                  />
                  {member.consent ? (
                    <StatusBadge tone={member.consent.tone}>{member.consent.text}</StatusBadge>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {unnamed > 0 ? (
            <p className="text-sm text-muted-foreground">
              {unnamed} sin nombre (se cargan en el ingreso)
            </p>
          ) : null}
        </FoldSection>
      ) : null}

      <section className="flex flex-col gap-3" aria-label="Resumen">
        <h2 className="text-lg font-semibold">5. Resumen</h2>
        {!quote ? (
          <p className="text-base text-muted-foreground">
            Elegí qué y a qué hora para ver el total.
          </p>
        ) : (
          <Card className="flex flex-col gap-2">
            <ul className="flex flex-col gap-2">
              {quote.lines.map((line, index) => (
                <li key={index} className="flex flex-col">
                  <div className="flex justify-between gap-2">
                    <span className="break-words">
                      {line.name}
                      {line.variantName ? ` ${line.variantName}` : ""} ×{line.quantity}
                    </span>
                    <span className="font-semibold">{formatMoney(line.total)}</span>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {formatMoney(line.unitPrice)} c/u · {line.priceSource}
                  </span>
                  {line.discounts.map((d) => (
                    <span key={d.label} className="text-sm text-success">
                      {d.label} · −{formatMoney(d.amount)}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t border-border pt-2 text-xl font-bold">
              <span>Total</span>
              <span>
                {quote.listTotal !== quote.total ? (
                  <span className="mr-2 text-base font-normal text-muted-foreground line-through">
                    {formatMoney(quote.listTotal)}
                  </span>
                ) : null}
                {formatMoney(quote.total)}
              </span>
            </p>
            {discounts.length ? (
              <ul className="flex flex-col gap-1 text-sm" aria-label="Descuentos">
                {discounts.map((d, index) => (
                  <li key={index} className="flex items-center justify-between gap-2">
                    <span>
                      {d.kind === "percent" ? `${d.value} %` : formatMoney(d.value)} ·{" "}
                      {d.scope === "sale" ? "toda la reserva" : quote.lines[d.lineIndex ?? 0]?.name}{" "}
                      · {d.reason}
                    </span>
                    <Button
                      variant="ghost"
                      onClick={() => setDiscounts((list) => list.filter((_, i) => i !== index))}
                    >
                      Quitar
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {quote.needsAuthorization ? (
              <p role="status" className="text-sm font-medium text-warning">
                El descuento supera tu tope: al confirmar, lo autoriza con su PIN alguien con un
                tope mayor.
              </p>
            ) : null}
            <div>
              <Button variant="outline" onClick={() => setDiscounting(true)}>
                Hacer un descuento
              </Button>
            </div>
            {quote.ageWarnings.map((warning) => (
              <p key={warning} role="alert" className="text-base font-medium text-warning">
                {warning}
              </p>
            ))}
            {quote.ageWarnings.length ? (
              <CheckboxField
                id={`${uid}-age-ok`}
                label="Seguir igual"
                checked={acceptAge}
                onCheckedChange={setAcceptAge}
              />
            ) : null}
          </Card>
        )}
        <FoldSection title="Canal y notas">
          <Select
            id={`${uid}-channel`}
            label="Canal"
            options={[
              { value: "reception", label: "Recepción" },
              { value: "phone", label: "Teléfono o WhatsApp" },
            ]}
            value={channel}
            onChange={(event) => setChannel(event.target.value as "reception" | "phone")}
          />
          <TextField
            id={`${uid}-notes`}
            label="Notas internas"
            maxLength={500}
            value={notes}
            hint="No las ve el cliente."
            onChange={(event) => setNotes(event.target.value)}
          />
        </FoldSection>
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
        {!holderReady ? (
          <p className="text-sm text-muted-foreground">
            Elegí el cliente (o «Sin datos») para confirmar.
          </p>
        ) : null}
        <Button
          className="min-h-14 text-lg"
          disabled={pending || !quote || !startsAt || !holderReady || needsAgeOk}
          onClick={() => void confirm()}
        >
          Confirmar reserva
        </Button>
        <DiscountSheet
          open={discounting}
          onOpenChange={setDiscounting}
          lines={(quote?.lines ?? []).map((line, index) => ({
            index,
            name: `${line.name}${line.variantName ? ` ${line.variantName}` : ""}`,
          }))}
          preview={async (draft) => {
            if (!startsAt) return { error: "Elegí la hora primero." };
            const next = [
              ...discounts.filter((d) => draft.scope !== "sale" || d.scope !== "sale"),
              draft,
            ];
            const result = await quoteReceptionBookingAction({
              locationId,
              startsAt,
              lines,
              customerId: customer?.id ?? null,
              participantIds: chosen,
              discounts: next,
            });
            if (!result.ok) return { error: result.message };
            return {
              listTotal: result.data.listTotal,
              before: quote?.total ?? result.data.listTotal,
              after: result.data.total,
              percent: result.data.effectivePercents.at(-1) ?? 0,
              needsAuthorization: result.data.needsAuthorization,
            };
          }}
          onApply={(draft) => {
            setDiscounts((list) => [
              ...list.filter((d) => draft.scope !== "sale" || d.scope !== "sale"),
              draft,
            ]);
            setDiscounting(false);
          }}
        />
        <ApprovalDialog
          open={approving}
          kind="authorize"
          title="Autorizar el descuento"
          description="Necesitás la autorización de alguien con un tope mayor."
          action="bookings.reception.create"
          payload={payload()}
          onApproved={(token) => confirm(token)}
          onCancel={() => setApproving(false)}
        />
      </section>

      <BottomSheet open={creating} onOpenChange={setCreating} title="Cliente nuevo">
        {creating ? (
          <NewCustomerForm
            onCreated={(created) => {
              setCreating(false);
              void pickCustomer(created);
            }}
          />
        ) : null}
      </BottomSheet>
    </div>
  );
}
