"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  EmptyState,
  MonthCalendar,
  QuantityStepper,
  SlotPicker,
  StepHeader,
  TurnstileWidget,
  type CalendarDayStatus,
  type SlotOption,
} from "@/ui";
import {
  getWebAvailabilityAction,
  holdWebBookingAction,
  quoteWebBookingAction,
} from "../actions/web-actions";

export interface WebProductView {
  id: string;
  name: string;
  shortDescription: string | null;
  imageUrl: string | null;
  priceText: string;
}

interface Saved {
  quantities: Record<string, number>;
  extras: Record<string, number>;
  date: string | null;
  startsAt: string | null;
  month: string;
}

/** Lo elegido se guarda en el navegador para retomarlo después de entrar: solo productos, cantidades, día y hora. */
const STORAGE_KEY = "fj-reservar";

function readSaved(): Saved | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function writeSaved(value: Saved | null) {
  try {
    if (value) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sin almacenamiento (modo privado): se sigue igual, solo no se retoma.
  }
}

/**
 * La reserva web (plan de la etapa 4, paso RS8): qué y cuántos → qué día → a qué hora (con el total de
 * cada hora) → medias → entrar (si no entró) → quiénes saltan → resumen y "Reservar y pagar". La
 * disponibilidad y los precios los da el servidor.
 */
export function WebBookingFlow({
  jumps,
  extras,
  loggedIn,
  profileComplete,
  family,
  thisMonth,
  lastMonth,
  siteKey,
}: {
  jumps: WebProductView[];
  extras: WebProductView[];
  loggedIn: boolean;
  profileComplete: boolean;
  family: { id: string; name: string }[];
  thisMonth: string;
  lastMonth: string;
  /** Clave pública de Turnstile (vacía si no hay captcha). */
  siteKey: string;
}) {
  const router = useRouter();
  const uid = React.useId();
  const [step, setStep] = React.useState(1);
  const [quantities, setQuantities] = React.useState<Record<string, number>>({});
  const [extraQty, setExtraQty] = React.useState<Record<string, number>>({});
  const [month, setMonth] = React.useState(thisMonth);
  const [date, setDate] = React.useState<string | null>(null);
  const [startsAt, setStartsAt] = React.useState<string | null>(null);
  const [days, setDays] = React.useState<{ date: string; status: CalendarDayStatus }[] | null>(
    null,
  );
  const [hours, setHours] = React.useState<SlotOption[] | null>(null);
  const [chosen, setChosen] = React.useState<string[]>([]);
  const [summary, setSummary] = React.useState<{
    lines: { name: string; quantity: number; discounts: string[]; total: string }[];
    totalText: string;
    arrivalMinutes: number;
  } | null>(null);
  const [token, setToken] = React.useState("");
  const [resetKey, setResetKey] = React.useState(0);
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const [requestKey, setRequestKey] = React.useState("");

  // Retomar lo elegido (por ejemplo, después de entrar con la cuenta). Se lee del navegador después de
  // mostrar la página (en el servidor no hay almacenamiento).
  React.useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    const saved = readSaved();
    setRequestKey(crypto.randomUUID());
    if (!saved) return;
    setQuantities(saved.quantities);
    setExtraQty(saved.extras);
    setMonth(saved.month);
    setDate(saved.date);
    setStartsAt(saved.startsAt);
    if (saved.startsAt) setStep(loggedIn ? 6 : 5);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [loggedIn]);

  const jumpLines = Object.entries(quantities)
    .filter(([, q]) => q > 0)
    .map(([productId, quantity]) => ({ productId, quantity }));
  const allLines = [
    ...jumpLines,
    ...Object.entries(extraQty)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity })),
  ];
  const jumpKey = JSON.stringify(jumpLines);
  const allKey = JSON.stringify(allLines);

  // Una vez reservada, lo elegido no se vuelve a guardar (la próxima reserva empieza de cero).
  const finished = React.useRef(false);
  React.useEffect(() => {
    if (finished.current) return;
    writeSaved(jumpLines.length ? { quantities, extras: extraQty, date, startsAt, month } : null);
  });

  // Días del mes con color (solo con los saltos elegidos).
  React.useEffect(() => {
    if (step !== 2 || jumpKey === "[]") return;
    let alive = true;
    void getWebAvailabilityAction({ lines: JSON.parse(jumpKey), month }).then((result) => {
      if (!alive) return;
      if (!result.ok) return setError(result.message);
      setError(undefined);
      setDays(result.data.days);
    });
    return () => {
      alive = false;
    };
  }, [step, month, jumpKey]);

  // Horas del día con su color, "Quedan N" y el total de cada hora.
  React.useEffect(() => {
    if (step !== 3 || !date) return;
    let alive = true;
    void (async () => {
      const day = await getWebAvailabilityAction({ lines: JSON.parse(jumpKey), date });
      if (!alive) return;
      if (!day.ok) return setError(day.message);
      const sellable = day.data.hours.filter((h) => h.sellable).map((h) => h.value);
      const prices = sellable.length
        ? await quoteWebBookingAction({ lines: JSON.parse(jumpKey), hours: sellable })
        : null;
      if (!alive) return;
      const priceOf = new Map(
        prices && prices.ok ? prices.data.totals.map((t) => [t.value, t.total]) : [],
      );
      setError(undefined);
      setHours(day.data.hours.map((h) => ({ ...h, price: priceOf.get(h.value) ?? null })));
    })();
    return () => {
      alive = false;
    };
  }, [step, date, jumpKey]);

  // El resumen del servidor con todo lo elegido.
  React.useEffect(() => {
    if (step !== 7 || !startsAt) return;
    let alive = true;
    void quoteWebBookingAction({ lines: JSON.parse(allKey), startsAt }).then((result) => {
      if (!alive) return;
      if (!result.ok || !result.data.summary)
        return setError(result.ok ? undefined : result.message);
      setError(undefined);
      setSummary(result.data.summary);
    });
    return () => {
      alive = false;
    };
  }, [step, startsAt, allKey]);

  async function reserve() {
    if (pending || !startsAt) return;
    setPending(true);
    setError(undefined);
    const result = await holdWebBookingAction({
      lines: allLines,
      startsAt,
      participantIds: chosen,
      captchaToken: token,
      requestKey,
    });
    setPending(false);
    if (!result.ok) {
      setToken("");
      setResetKey((n) => n + 1);
      setRequestKey(crypto.randomUUID());
      return setError(result.message);
    }
    finished.current = true;
    writeSaved(null);
    if (result.data.checkoutUrl) window.location.assign(result.data.checkoutUrl);
    else router.push(`/reservar/listo/${result.data.code}`);
  }

  const total = 7;
  const back = (to: number) => () => {
    setError(undefined);
    setStep(to);
  };

  return (
    <div className="flex flex-col gap-5">
      {step === 1 ? (
        <>
          <StepHeader step={1} total={total} title="¿Qué querés reservar?" />
          {jumps.length === 0 ? (
            <EmptyState title="Por ahora no hay saltos para reservar online" />
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {jumps.map((product) => (
                <li key={product.id}>
                  <Card className="flex h-full flex-col gap-2">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="aspect-video w-full rounded-ui object-cover"
                      />
                    ) : null}
                    <CardTitle>{product.name}</CardTitle>
                    {product.shortDescription ? (
                      <CardText className="text-sm">{product.shortDescription}</CardText>
                    ) : null}
                    <div className="mt-auto flex items-center justify-between gap-2">
                      <span className="font-semibold">{product.priceText}</span>
                      <QuantityStepper
                        label={product.name}
                        max={20}
                        value={quantities[product.id] ?? 0}
                        onChange={(value) => setQuantities((q) => ({ ...q, [product.id]: value }))}
                      />
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <Button size="large" disabled={jumpLines.length === 0} onClick={() => setStep(2)}>
            Seguir
          </Button>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <StepHeader step={2} total={total} title="¿Qué día?" onBack={back(1)} />
          {days === null ? (
            <p className="text-base text-muted-foreground">Cargando los días…</p>
          ) : (
            <MonthCalendar
              month={month}
              days={days}
              value={date}
              minMonth={thisMonth}
              maxMonth={lastMonth}
              onMonthChange={(next) => {
                setDays(null);
                setMonth(next);
              }}
              onChange={(next) => {
                setDate(next);
                setStartsAt(null);
                setHours(null);
                setStep(3);
              }}
            />
          )}
        </>
      ) : null}

      {step === 3 ? (
        <>
          <StepHeader step={3} total={total} title="¿A qué hora?" onBack={back(2)} />
          <p className="text-sm text-muted-foreground">El total cambia según el día y la hora.</p>
          {hours === null ? (
            <p className="text-base text-muted-foreground">Cargando las horas…</p>
          ) : (
            <SlotPicker
              options={hours}
              value={startsAt}
              onChange={(value) => {
                setStartsAt(value);
                setStep(4);
              }}
            />
          )}
        </>
      ) : null}

      {step === 4 ? (
        <>
          <StepHeader step={4} total={total} title="¿Sumás medias?" onBack={back(3)} />
          <p className="text-base text-muted-foreground">El talle lo elegís al llegar.</p>
          <ul className="flex flex-col gap-2">
            {extras.map((product) => (
              <li key={product.id}>
                <Card className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <CardTitle className="break-words text-base">{product.name}</CardTitle>
                    <CardText className="text-sm">{product.priceText}</CardText>
                  </div>
                  <QuantityStepper
                    label={product.name}
                    max={50}
                    value={extraQty[product.id] ?? 0}
                    onChange={(value) => setExtraQty((q) => ({ ...q, [product.id]: value }))}
                  />
                </Card>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button size="large" onClick={() => setStep(loggedIn ? 6 : 5)}>
              Seguir
            </Button>
            {Object.values(extraQty).every((q) => !q) ? (
              <Button variant="ghost" onClick={() => setStep(loggedIn ? 6 : 5)}>
                No, gracias
              </Button>
            ) : null}
          </div>
        </>
      ) : null}

      {step === 5 ? (
        <>
          <StepHeader
            step={5}
            total={total}
            title="Para reservar, entrá con tu cuenta"
            onBack={back(4)}
          />
          <CardText>
            Así te avisamos y encontrás tu reserva en «Mis reservas». Lo que elegiste queda
            guardado.
          </CardText>
          <Link
            href="/ingresar?volver=/reservar"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-6 text-lg font-semibold text-brand-foreground"
          >
            Entrar
          </Link>
        </>
      ) : null}

      {step === 6 ? (
        <>
          <StepHeader step={6} total={total} title="¿Quiénes saltan?" onBack={back(4)} />
          {!profileComplete ? (
            <Card className="flex flex-col gap-2">
              <CardText>Antes de reservar, completá tus datos.</CardText>
              <Link href="/cuenta/completar" className="font-semibold text-brand underline">
                Completar mis datos
              </Link>
            </Card>
          ) : (
            <>
              <p className="text-base text-muted-foreground">
                Es opcional: si no lo sabés todavía, lo decís en recepción.
              </p>
              {family.length ? (
                <ul className="flex flex-col gap-2">
                  {family.map((member) => (
                    <li key={member.id}>
                      <CheckboxField
                        id={`${uid}-${member.id}`}
                        label={member.name}
                        checked={chosen.includes(member.id)}
                        onCheckedChange={(checked) =>
                          setChosen((list) =>
                            checked ? [...list, member.id] : list.filter((id) => id !== member.id),
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link href="/cuenta/familia" className="font-semibold text-brand underline">
                Agregar un chico
              </Link>
              <div className="flex flex-wrap gap-2">
                <Button size="large" onClick={() => setStep(7)}>
                  Seguir
                </Button>
                {chosen.length === 0 ? (
                  <Button variant="ghost" onClick={() => setStep(7)}>
                    Lo digo después
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </>
      ) : null}

      {step === 7 ? (
        <>
          <StepHeader step={7} total={total} title="Revisá tu reserva" onBack={back(6)} />
          {summary ? (
            <Card className="flex flex-col gap-2">
              <ul className="flex flex-col gap-2">
                {summary.lines.map((line, index) => (
                  <li key={index} className="flex flex-col">
                    <span className="flex justify-between gap-2">
                      <span className="break-words">
                        {line.name} ×{line.quantity}
                      </span>
                      <span className="font-semibold">{line.total}</span>
                    </span>
                    {line.discounts.map((d) => (
                      <span key={d} className="text-sm text-success">
                        {d}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
              <p className="flex justify-between border-t border-border pt-2 text-xl font-bold">
                <span>Total</span>
                <span>{summary.totalText}</span>
              </p>
              {summary.arrivalMinutes ? (
                <p className="text-base font-medium">
                  Llegá {summary.arrivalMinutes} minutos antes.
                </p>
              ) : null}
            </Card>
          ) : (
            <p className="text-base text-muted-foreground">Calculando el total…</p>
          )}
          {siteKey ? (
            <TurnstileWidget siteKey={siteKey} onToken={setToken} resetKey={resetKey} />
          ) : null}
          <Button
            size="large"
            disabled={pending || !summary || (Boolean(siteKey) && !token)}
            onClick={() => void reserve()}
          >
            Reservar y pagar
          </Button>
        </>
      ) : null}

      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
