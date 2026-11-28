"use client";

import * as React from "react";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "./primitives/dialog";
import { Button } from "./primitives/button";
import { X } from "./icons";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  /** Botones al pie (por ejemplo, la acción principal). */
  footer?: React.ReactNode;
}

function Frame({
  placement,
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: DialogProps & { placement: "center" | "sheet" }) {
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        placement={placement}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Cerrar">
              <X className="size-5" aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        {children}
        {footer ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>
        ) : null}
      </DialogContent>
    </DialogRoot>
  );
}

/** Diálogo centrado. El único diálogo del sistema. */
export function Dialog(props: DialogProps) {
  return <Frame placement="center" {...props} />;
}

/** Panel inferior: en celular sube desde abajo; en pantallas grandes se muestra centrado. */
export function BottomSheet(props: DialogProps) {
  return <Frame placement="sheet" {...props} />;
}
