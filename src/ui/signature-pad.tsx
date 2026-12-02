"use client";

import * as React from "react";
import SignaturePadLib from "signature_pad";
import { cn } from "./cn";
import { Button } from "./primitives/button";

/**
 * Recuadro para firmar con el dedo (o el mouse). El único del sistema: lo usan la tablet del local y
 * el celular del cliente. Devuelve la firma como PNG (`data:image/png;base64,…`) o `null` si está vacío.
 */
export function SignaturePad({
  id,
  label = "Firma",
  onChange,
  disabled,
  className,
}: {
  id: string;
  label?: string;
  onChange: (dataUrl: string | null) => void;
  disabled?: boolean;
  className?: string;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const padRef = React.useRef<SignaturePadLib | null>(null);
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pad = new SignaturePadLib(canvas, { penColor: "#111111", minWidth: 1.2, maxWidth: 3 });
    padRef.current = pad;
    const emit = () => onChangeRef.current(pad.isEmpty() ? null : pad.toDataURL("image/png"));
    pad.addEventListener("endStroke", emit);

    // El lienzo se dibuja a la densidad de la pantalla; al cambiar de tamaño se borra (como en papel nuevo).
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad.clear();
      onChangeRef.current(null);
    };
    resize();
    const observer = new ResizeObserver(() => {
      if (
        canvas.width !== Math.round(canvas.offsetWidth * Math.max(window.devicePixelRatio || 1, 1))
      )
        resize();
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      pad.removeEventListener("endStroke", emit);
      pad.off();
    };
  }, []);

  React.useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;
    if (disabled) pad.off();
    else pad.on();
  }, [disabled]);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-base font-medium text-foreground">
          {label}
        </label>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          onClick={() => {
            padRef.current?.clear();
            onChange(null);
          }}
        >
          Borrar
        </Button>
      </div>
      <canvas
        id={id}
        ref={canvasRef}
        aria-label={`${label}: firmá con el dedo en el recuadro`}
        className="h-[200px] w-full touch-none rounded-ui border-2 border-dashed border-border bg-white"
      />
      <p className="text-sm text-muted-foreground">Firmá con el dedo en el recuadro.</p>
    </div>
  );
}
