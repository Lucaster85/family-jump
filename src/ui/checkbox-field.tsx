"use client";

import * as React from "react";
import { cn } from "./cn";
import { Checkbox } from "./primitives/checkbox";
import { Switch } from "./primitives/switch";

interface ToggleFieldProps {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

function ToggleRow({
  id,
  label,
  hint,
  className,
  children,
}: Pick<ToggleFieldProps, "id" | "label" | "hint" | "className"> & { children: React.ReactNode }) {
  return (
    <div className={cn("flex min-h-11 items-center gap-3", className)}>
      {children}
      <label htmlFor={id} className="flex flex-col text-base text-foreground">
        {label}
        {hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
      </label>
    </div>
  );
}

/** Casilla con etiqueta. */
export function CheckboxField({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
  className,
}: ToggleFieldProps) {
  return (
    <ToggleRow id={id} label={label} hint={hint} className={className}>
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
    </ToggleRow>
  );
}

/** Interruptor con etiqueta (prender o apagar algo). */
export function SwitchField({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
  className,
}: ToggleFieldProps) {
  return (
    <ToggleRow id={id} label={label} hint={hint} className={className}>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} />
    </ToggleRow>
  );
}
