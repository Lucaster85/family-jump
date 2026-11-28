import * as React from "react";
import { cn } from "./cn";
import { Field, describedBy, type FieldProps } from "./field";
import { inputClasses } from "./primitives/input";
import { ChevronDown } from "./icons";

export interface SelectOption {
  value: string;
  label: string;
}

type SelectProps = Omit<FieldProps, "htmlFor" | "children"> &
  Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "id" | "children"> & {
    id: string;
    options: SelectOption[];
    /** Texto de la opción vacía ("Elegí una opción"). Si falta, no hay opción vacía. */
    placeholder?: string;
  };

/** Selector simple de una lista corta y fija. Usa el selector nativo, el mejor en celular. */
export function Select({
  id,
  label,
  error,
  hint,
  required,
  className,
  options,
  placeholder,
  ...select
}: SelectProps) {
  return (
    <Field
      label={label}
      htmlFor={id}
      error={error}
      hint={hint}
      required={required}
      className={className}
    >
      <div className="relative">
        <select
          id={id}
          required={required}
          className={cn(inputClasses, "appearance-none pr-10")}
          {...describedBy(id, error, hint)}
          {...select}
        >
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
      </div>
    </Field>
  );
}
