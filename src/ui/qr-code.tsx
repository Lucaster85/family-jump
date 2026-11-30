"use client";

import QRCode from "qrcode";
import * as React from "react";

interface Props {
  /** Lo que codifica el QR (se genera en el navegador: el contenido nunca sale del dispositivo). */
  value: string;
  /** Texto para lectores de pantalla. */
  label?: string;
}

/** Código QR dibujado en SVG, con fondo blanco y margen para que cualquier cámara lo lea. */
export function QrCode({ value, label = "Código QR" }: Props) {
  const [svg, setSvg] = React.useState<string | null>(null);

  React.useEffect(() => {
    let current = true;
    QRCode.toString(value, { type: "svg", margin: 2, errorCorrectionLevel: "M" })
      .then((result) => {
        if (current) setSvg(result);
      })
      .catch(() => {
        if (current) setSvg(null);
      });
    return () => {
      current = false;
    };
  }, [value]);

  if (!svg) return null;
  return (
    <div
      role="img"
      aria-label={label}
      data-testid="qr-code"
      className="mx-auto w-48 max-w-full overflow-hidden rounded-ui border border-border bg-white [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
      // El SVG lo genera la librería a partir de nuestro texto: no contiene contenido de terceros.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
