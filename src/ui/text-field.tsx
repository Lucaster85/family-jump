import * as React from "react";
import { Field, describedBy, type FieldProps } from "./field";
import { Input } from "./primitives/input";

type TextFieldProps = Omit<FieldProps, "htmlFor" | "children"> &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "id"> & { id: string };

/** Campo de texto con etiqueta y error. */
export function TextField({
  id,
  label,
  error,
  hint,
  className,
  required,
  ...input
}: TextFieldProps) {
  return (
    <Field
      label={label}
      htmlFor={id}
      error={error}
      hint={hint}
      required={required}
      className={className}
    >
      <Input id={id} required={required} {...describedBy(id, error, hint)} {...input} />
    </Field>
  );
}
