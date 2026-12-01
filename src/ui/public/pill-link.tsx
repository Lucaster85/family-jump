import Link from "next/link";
import * as React from "react";
import { cn } from "../cn";

type Tone = "primary" | "secondary" | "light" | "outline";

const TONES: Record<Tone, string> = {
  primary: "bg-brand text-brand-foreground hover:opacity-90",
  secondary: "bg-accent text-accent-foreground hover:opacity-90",
  // Sobre una franja de color: píldora blanca.
  light: "bg-white text-zinc-900 hover:bg-white/90",
  outline: "border-2 border-current bg-transparent hover:bg-white/10",
};

/** Botón en forma de píldora para los enlaces destacados de la web (reservar, preguntas frecuentes…). */
export function PillLink({
  href,
  tone = "primary",
  className,
  children,
  external,
}: {
  href: string;
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
  external?: boolean;
}) {
  const classes = cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition",
    TONES[tone],
    className,
  );
  if (external || /^(https?:|mailto:|tel:)/i.test(href)) {
    return (
      <a href={href} className={classes} rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
