import * as React from "react";
import { Field, describedBy, type FieldProps } from "./field";
import { Input } from "./primitives/input";

type DateFieldProps = Omit<FieldProps, "htmlFor" | "children"> &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "type"> & { id: string };

/** Campo de fecha ("AAAA-MM-DD"). Usa el selector nativo, que es el mejor en celular. */
export function DateField({
  id,
  label,
  error,
  hint,
  className,
  required,
  ...input
}: DateFieldProps) {
  return (
    <Field
      label={label}
      htmlFor={id}
      error={error}
      hint={hint}
      required={required}
      className={className}
    >
      <Input id={id} type="date" required={required} {...describedBy(id, error, hint)} {...input} />
    </Field>
  );
}
