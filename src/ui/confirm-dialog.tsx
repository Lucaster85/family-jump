"use client";

import * as React from "react";
import { Dialog } from "./dialog";
import { Button } from "./primitives/button";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Para acciones que no se pueden deshacer: el botón se muestra en rojo. */
  destructive?: boolean;
  /** Mientras se procesa, no se puede confirmar dos veces. */
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Contenido extra entre el mensaje y los botones (por ejemplo, un campo de nota). */
  children?: React.ReactNode;
}

/** Confirmación de una acción. La usa todo lo que borra, anula o no se puede deshacer. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  destructive,
  pending,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
      title={title}
      description={message}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={pending}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
