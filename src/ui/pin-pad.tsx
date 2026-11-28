"use client";

import * as React from "react";
import { cn } from "./cn";
import { Delete } from "./icons";
import { Button } from "./primitives/button";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Teclado numérico para ingresar el PIN en un puesto del local: botones grandes, sin teclado del
 * dispositivo. El PIN tiene entre `minLength` y `maxLength` dígitos (por defecto, 4 a 6).
 */
export function PinPad({
  onSubmit,
  minLength = 4,
  maxLength = 6,
  error,
  disabled,
  submitLabel = "Ingresar",
}: {
  onSubmit: (pin: string) => void;
  minLength?: number;
  maxLength?: number;
  error?: string;
  disabled?: boolean;
  submitLabel?: string;
}) {
  const [pin, setPin] = React.useState("");

  const press = (digit: string) =>
    setPin((current) => (current.length < maxLength ? current + digit : current));
  const erase = () => setPin((current) => current.slice(0, -1));
  const submit = () => {
    if (pin.length < minLength || disabled) return;
    onSubmit(pin);
    setPin("");
  };

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col gap-4">
      <div
        role="status"
        aria-label={`${pin.length} de ${maxLength} dígitos`}
        className="flex justify-center gap-3 py-2"
      >
        {Array.from({ length: maxLength }, (_, index) => (
          <span
            key={index}
            className={cn(
              "size-4 rounded-full border-2 border-foreground",
              index < pin.length && "bg-foreground",
            )}
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-center text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-3 gap-3">
        {DIGITS.map((digit) => (
          <Button
            key={digit}
            variant="outline"
            size="large"
            disabled={disabled}
            onClick={() => press(digit)}
          >
            {digit}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="large"
          aria-label="Borrar"
          disabled={disabled || pin.length === 0}
          onClick={erase}
        >
          <Delete className="size-6" aria-hidden="true" />
        </Button>
        <Button variant="outline" size="large" disabled={disabled} onClick={() => press("0")}>
          0
        </Button>
        <Button size="large" disabled={disabled || pin.length < minLength} onClick={submit}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
