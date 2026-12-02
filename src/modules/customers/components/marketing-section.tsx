"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { MARKETING_SOURCE_LABELS, type MarketingSource } from "@/core/customers/marketing-text";
import { Card, CardList, CardText, SwitchField, useToast } from "@/ui";
import { setMarketingChoiceAction } from "../actions/customer-actions";

export interface MarketingHistoryView {
  id: string;
  channel: "email" | "whatsapp";
  action: "opt_in" | "opt_out";
  source: MarketingSource;
  whenText: string;
  who: string | null;
}

const CHANNEL = { email: "Email", whatsapp: "WhatsApp" } as const;

/** Comunicaciones del cliente en su ficha: el estado de cada canal y el historial (prueba de la elección). */
export function MarketingSection({
  customerId,
  choices,
  texts,
  history,
  canEdit,
}: {
  customerId: string;
  choices: { email: boolean; whatsapp: boolean };
  texts: { email: string; whatsapp: string };
  history: MarketingHistoryView[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [pending, setPending] = React.useState(false);

  async function change(channel: "email" | "whatsapp", optIn: boolean) {
    setPending(true);
    const result = await setMarketingChoiceAction({ customerId, channel, optIn });
    setPending(false);
    if (!result.ok) {
      toast.show(result.message, "error");
      return;
    }
    toast.show("Guardado", "success");
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="text-lg font-semibold">
        Comunicaciones
      </h2>
      <SwitchField
        id={`${uid}-email`}
        label={texts.email}
        checked={choices.email}
        disabled={pending || !canEdit}
        onCheckedChange={(optIn) => void change("email", optIn)}
      />
      <SwitchField
        id={`${uid}-wa`}
        label={texts.whatsapp}
        checked={choices.whatsapp}
        disabled={pending || !canEdit}
        onCheckedChange={(optIn) => void change("whatsapp", optIn)}
      />
      {history.length > 0 ? (
        <details className="rounded-ui border border-border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">
            Historial ({history.length})
          </summary>
          <div className="pt-2">
            <CardList
              items={history}
              getKey={(item) => item.id}
              empty={{ title: "Sin cambios" }}
              renderItem={(item) => (
                <Card className="flex flex-col gap-1">
                  <CardText>
                    <strong>{CHANNEL[item.channel]}:</strong>{" "}
                    {item.action === "opt_in" ? "aceptó" : "se dio de baja"}
                  </CardText>
                  <CardText className="text-sm">
                    {item.whenText} · {MARKETING_SOURCE_LABELS[item.source]}
                    {item.who ? ` (${item.who})` : ""}
                  </CardText>
                </Card>
              )}
            />
          </div>
        </details>
      ) : null}
    </section>
  );
}
