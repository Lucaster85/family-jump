"use client";

import * as React from "react";
import { Button, Card, CardText, CardTitle, TextField } from "@/ui";
import { submitInquiryAction } from "../actions/inquiry-actions";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Carga el script de Turnstile una sola vez. Lo agrega un script que ya es de confianza (`strict-dynamic`). */
function loadTurnstile(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile no cargó")),
    );
    script.addEventListener("error", () => reject(new Error("Turnstile no cargó")));
  });
}

/**
 * Formulario de consulta de la web. Lleva un campo trampa (invisible para las personas) y la
 * protección de Cloudflare Turnstile; la respuesta se vuelve a validar en el servidor.
 */
export function InquiryForm({ siteKey }: { siteKey: string }) {
  const uid = React.useId();
  const widget = React.useRef<HTMLDivElement>(null);
  const widgetId = React.useRef<string | undefined>(undefined);
  const [token, setToken] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [trap, setTrap] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const [captchaError, setCaptchaError] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !widget.current) return;
        widgetId.current = api.render(widget.current, {
          sitekey: siteKey,
          callback: (value) => setToken(value),
          "expired-callback": () => setToken(""),
          "error-callback": () => {
            setToken("");
            setCaptchaError(true);
          },
        });
      })
      .catch(() => setCaptchaError(true));
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
    };
  }, [siteKey]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setErrors({});
    const result = await submitInquiryAction({
      name,
      email,
      phone,
      message,
      website: trap,
      captchaToken: token,
    });
    setPending(false);
    if (result.ok) return setDone(true);
    // Un token usado no vale de nuevo: se pide uno nuevo.
    setToken("");
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
    const fields = result.fieldErrors ?? {};
    setErrors({
      name: fields.name?.[0],
      email: fields.email?.[0],
      phone: fields.phone?.[0],
      message:
        fields.message?.[0] ?? (Object.keys(fields).length === 0 ? result.message : undefined),
    });
  }

  if (done) {
    return (
      <Card role="status" className="flex flex-col gap-2">
        <CardTitle>¡Gracias por escribirnos!</CardTitle>
        <CardText>Recibimos tu consulta y te respondemos a la brevedad.</CardText>
      </Card>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-3"
      aria-label="Formulario de consulta"
    >
      <TextField
        id={`${uid}-name`}
        label="Nombre"
        autoComplete="name"
        required
        maxLength={120}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
      />
      <TextField
        id={`${uid}-email`}
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={150}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
        hint="Dejanos un email o un teléfono."
      />
      <TextField
        id={`${uid}-phone`}
        label="Teléfono"
        type="tel"
        autoComplete="tel"
        maxLength={40}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        error={errors.phone}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-message`} className="text-base font-medium">
          Tu consulta <span aria-hidden="true">*</span>
        </label>
        <textarea
          id={`${uid}-message`}
          required
          rows={5}
          maxLength={1000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? `${uid}-message-error` : undefined}
          className="min-h-32 w-full rounded-ui border border-border bg-background px-3 py-2 text-base leading-6 aria-[invalid=true]:border-danger"
        />
        {errors.message ? (
          <p id={`${uid}-message-error`} role="alert" className="text-sm font-medium text-danger">
            {errors.message}
          </p>
        ) : null}
      </div>
      {/* Campo trampa: fuera de pantalla y fuera del orden de tabulación. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          No completar este campo
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={trap}
            onChange={(event) => setTrap(event.target.value)}
          />
        </label>
      </div>
      <div ref={widget} data-testid="turnstile" className="min-h-16" />
      {captchaError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          No se pudo cargar la verificación. Recargá la página o escribinos por teléfono o WhatsApp.
        </p>
      ) : null}
      <Button type="submit" size="large" disabled={pending || token === ""}>
        {pending ? "Enviando…" : "Enviar consulta"}
      </Button>
    </form>
  );
}
