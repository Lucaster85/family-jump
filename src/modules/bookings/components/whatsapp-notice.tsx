"use client";

import * as React from "react";
import { logWhatsappNoticeAction } from "../actions/notice-actions";

/**
 * "Avisar por WhatsApp": abre WhatsApp con el texto que armó el servidor y queda registrado. Una vez
 * tocado se marca, para no avisar dos veces sin querer.
 */
export function WhatsappNotice({
  code,
  url,
  label = "Avisar por WhatsApp",
}: {
  code: string;
  url: string;
  label?: string;
}) {
  const [opened, setOpened] = React.useState(false);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        setOpened(true);
        void logWhatsappNoticeAction({ code });
      }}
      className="inline-flex min-h-11 items-center rounded-ui border-2 border-border px-4 font-medium"
    >
      {opened ? "✓ Avisado por WhatsApp" : label}
    </a>
  );
}
