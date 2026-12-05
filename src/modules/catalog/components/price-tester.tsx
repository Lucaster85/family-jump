"use client";

import * as React from "react";
import { formatMoney, isZeroMoney } from "@/core/money";
import type { QuoteResult } from "@/core/pricing/quote";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  EmptyState,
  FoldSection,
  LookupSelect,
  Select,
  TextField,
  icons,
} from "@/ui";
import { quotePreviewAction, quoteProductOptionsAction } from "../actions/quote-actions";

interface ProductOptions {
  type: string;
  variants: { id: string; name: string; isActive: boolean }[];
  groups: {
    id: string;
    name: string;
    minChoices: number;
    maxChoices: number;
    options: { id: string; label: string; isDefault: boolean }[];
  }[];
}

interface Line {
  key: number;
  productId: string;
  productName: string;
  options: ProductOptions;
  variantId: string;
  quantity: string;
  selections: Record<string, string[]>;
}

const SOURCE: Record<string, string> = { base: "precio base", variant: "precio de la variante" };

/**
 * "Probar precios" (paso CA6): una compra de prueba (productos, variante, cantidad u opciones, día y hora de
 * la visita, canal y momento de compra). El **servidor** la calcula con el mismo cálculo que la reserva y
 * la caja; se recalcula al tocar "Calcular".
 */
export function PriceTester({
  locations,
  defaultVisitAt,
  timeZone,
}: {
  locations: { id: string; name: string }[];
  /** Mañana a las 11, en hora del negocio ("AAAA-MM-DDTHH:mm"). */
  defaultVisitAt: string;
  timeZone: string;
}) {
  const uid = React.useId();
  const [visitAt, setVisitAt] = React.useState(defaultVisitAt);
  const [purchasedAt, setPurchasedAt] = React.useState("");
  const [channel, setChannel] = React.useState<"web" | "pos">("pos");
  const [locationId, setLocationId] = React.useState(locations[0]?.id ?? "");
  const [lines, setLines] = React.useState<Line[]>([]);
  const [nextKey, setNextKey] = React.useState(1);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [result, setResult] = React.useState<QuoteResult | null>(null);

  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  async function addProduct(productId: string, name: string) {
    setError(undefined);
    const response = await quoteProductOptionsAction({ productId });
    if (!response.ok) {
      setError(response.message);
      return;
    }
    const options = response.data;
    setLines((current) => [
      ...current,
      {
        key: nextKey,
        productId,
        productName: name,
        options,
        variantId: "",
        quantity: options.type === "event_package" ? "10" : "1",
        selections: Object.fromEntries(
          options.groups.map((g) => [g.id, g.options.filter((o) => o.isDefault).map((o) => o.id)]),
        ),
      },
    ]);
    setNextKey(nextKey + 1);
    setResult(null);
  }

  async function calculate() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const response = await quotePreviewAction({
      lines: lines.map((line) => {
        const amount = Number.parseInt(line.quantity, 10);
        const perPerson = line.options.type === "event_package";
        return {
          productId: line.productId,
          variantId: line.variantId || null,
          ...(perPerson ? { persons: amount } : { quantity: amount }),
          ...(line.options.groups.length ? { selections: line.selections } : {}),
        };
      }),
      visitAt,
      purchasedAt,
      locationId: locationId || null,
      channel,
    });
    setPending(false);
    if (!response.ok) {
      setResult(null);
      setError(
        (response.fieldErrors ? Object.values(response.fieldErrors)[0]?.[0] : undefined) ??
          response.message,
      );
      return;
    }
    setResult(response.data);
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-label="Datos de la compra">
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            id={`${uid}-visit`}
            label="Para cuándo"
            type="datetime-local"
            value={visitAt}
            hint={`Día y hora de la visita (${timeZone}).`}
            onChange={(event) => setVisitAt(event.target.value)}
          />
          {locations.length > 1 ? (
            <Select
              id={`${uid}-location`}
              label="Sede"
              options={locations.map((l) => ({ value: l.id, label: l.name }))}
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
            />
          ) : null}
          <Select
            id={`${uid}-channel`}
            label="Canal"
            options={[
              { value: "pos", label: "Local" },
              { value: "web", label: "Web" },
            ]}
            value={channel}
            onChange={(event) => setChannel(event.target.value as "web" | "pos")}
          />
        </div>
        <FoldSection title="Momento de la compra">
          <TextField
            id={`${uid}-purchased`}
            label="Se compra el"
            type="datetime-local"
            value={purchasedAt}
            hint="Vacío: ahora. Sirve para probar cuándo se puede comprar una promoción."
            onChange={(event) => setPurchasedAt(event.target.value)}
          />
        </FoldSection>
      </section>

      <section className="flex flex-col gap-3" aria-label="Productos de la compra">
        <h2 className="text-lg font-semibold">Productos</h2>
        {lines.length === 0 ? (
          <EmptyState title="Agregá un producto para probar su precio" />
        ) : null}
        <ol className="flex flex-col gap-3">
          {lines.map((line) => {
            const perPerson = line.options.type === "event_package";
            return (
              <li key={line.key}>
                <Card className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="break-words">{line.productName}</CardTitle>
                    <Button
                      variant="ghost"
                      aria-label={`Quitar ${line.productName}`}
                      onClick={() => {
                        setLines(lines.filter((l) => l.key !== line.key));
                        setResult(null);
                      }}
                    >
                      Quitar
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <TextField
                      id={`${uid}-qty-${line.key}`}
                      label={perPerson ? "Invitados" : "Cantidad"}
                      inputMode="numeric"
                      value={line.quantity}
                      onChange={(event) => setLine(line.key, { quantity: event.target.value })}
                    />
                    {line.options.variants.length > 0 ? (
                      <Select
                        id={`${uid}-variant-${line.key}`}
                        label={perPerson ? "Modalidad" : "Variante"}
                        placeholder="Sin elegir"
                        options={line.options.variants.map((v) => ({
                          value: v.id,
                          label: v.isActive ? v.name : `${v.name} (apagada)`,
                        }))}
                        value={line.variantId}
                        onChange={(event) => setLine(line.key, { variantId: event.target.value })}
                      />
                    ) : null}
                  </div>
                  {line.options.groups.map((group) => (
                    <fieldset key={group.id} className="flex flex-col gap-1">
                      <legend className="text-base font-medium">
                        {group.name}{" "}
                        <span className="text-sm text-muted-foreground">
                          (de {group.minChoices} a {group.maxChoices})
                        </span>
                      </legend>
                      {group.options.map((option) => {
                        const chosen = line.selections[group.id] ?? [];
                        return (
                          <CheckboxField
                            key={option.id}
                            id={`${uid}-${line.key}-${option.id}`}
                            label={option.label}
                            checked={chosen.includes(option.id)}
                            onCheckedChange={(checked) => {
                              const next = checked
                                ? group.maxChoices === 1
                                  ? [option.id]
                                  : [...chosen, option.id]
                                : chosen.filter((value) => value !== option.id);
                              setLine(line.key, {
                                selections: { ...line.selections, [group.id]: next },
                              });
                            }}
                          />
                        );
                      })}
                    </fieldset>
                  ))}
                </Card>
              </li>
            );
          })}
        </ol>
        <LookupSelect
          id={`${uid}-add`}
          label="Agregar producto"
          lookupKey="products"
          value={null}
          placeholder="Buscá un producto"
          onChange={(productId, item) => {
            if (productId && item) void addProduct(productId, item.name);
          }}
        />
      </section>

      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div>
        <Button
          size="large"
          disabled={pending || lines.length === 0}
          onClick={() => void calculate()}
        >
          <icons.Check className="size-5" aria-hidden /> Calcular
        </Button>
      </div>

      {result ? (
        <section className="flex flex-col gap-3" aria-label="Resultado">
          <h2 className="text-lg font-semibold">Resultado</h2>
          {result.lines.map((line, index) => (
            <Card key={index} className="flex flex-col gap-1">
              <CardTitle className="break-words">
                {line.quantity} × {line.productName}
                {line.variantName ? ` · ${line.variantName}` : ""}
              </CardTitle>
              <CardText>
                Precio {formatMoney(line.price)} (
                {line.priceSource === "rule"
                  ? `regla «${line.ruleName}»`
                  : SOURCE[line.priceSource]}
                )
              </CardText>
              {!isZeroMoney(line.unitSurcharge) ? (
                <CardText className="text-sm">
                  Recargo de lo elegido: {formatMoney(line.unitSurcharge)} por{" "}
                  {line.quantity === 1 ? "unidad" : "cada uno"}
                </CardText>
              ) : null}
              {!isZeroMoney(line.eventSurcharge) ? (
                <CardText className="text-sm">
                  Extra por evento: {formatMoney(line.eventSurcharge)} (sin promociones)
                </CardText>
              ) : null}
              {line.discounts.map((discount) => (
                <CardText key={discount.promotionId} className="text-sm text-success">
                  <strong>{discount.label}</strong> · {discount.name}: −
                  {formatMoney(discount.amount)}
                </CardText>
              ))}
              <CardText className="font-semibold">Total: {formatMoney(line.total)}</CardText>
            </Card>
          ))}
          <Card className="flex flex-col gap-1">
            <p className="text-xl font-bold">Total {formatMoney(result.total)}</p>
            <p className="text-base">
              Ahorro: <strong>{formatMoney(result.discountTotal)}</strong>
            </p>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
