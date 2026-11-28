"use client";

import * as React from "react";
import { Field, describedBy, type FieldProps } from "./field";
import { formatMoneyInput, normalizeMoneyInput } from "./money-input";
import { Input } from "./primitives/input";

type MoneyFieldProps = Omit<FieldProps, "htmlFor" | "children"> & {
  id: string;
  /** Monto como texto con punto ("1234.50"), o vacío. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

/** Campo de monto: teclado numérico en celular, acepta coma o punto y muestra dos decimales. */
export function MoneyField({
  id,
  label,
  error,
  hint,
  className,
  required,
  value,
  onChange,
  placeholder = "0,00",
  disabled,
}: MoneyFieldProps) {
  const [invalidText, setInvalidText] = React.useState<string | null>(null);
  const shown = invalidText ?? value;
  const message =
    error ?? (invalidText !== null ? "Ingresá un monto válido, por ejemplo 1500,50." : undefined);

  return (
    <Field
      label={label}
      htmlFor={id}
      error={message}
      hint={hint}
      required={required}
      className={className}
    >
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={shown}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        {...describedBy(id, message, hint)}
        onChange={(event) => {
          const text = event.target.value;
          const normalized = normalizeMoneyInput(text);
          if (text.trim() === "") {
            setInvalidText(null);
            onChange("");
          } else if (normalized === null) {
            setInvalidText(text);
          } else {
            setInvalidText(null);
            onChange(normalized);
          }
        }}
        onBlur={() => {
          if (invalidText === null && value !== "") onChange(formatMoneyInput(value));
        }}
      />
    </Field>
  );
}
