import Markdown from "react-markdown";
import { RICH_TEXT_ALLOWED_ELEMENTS, safeLink } from "@/core/web/links-rich";
import { cn } from "./cn";

/**
 * Dibuja un texto enriquecido de la web (Markdown acotado). Solo pasan párrafos, negrita, cursiva,
 * listas, saltos de línea y links; todo lo demás se muestra como texto común. **Nunca dibuja HTML**
 * y los links peligrosos (`javascript:` y parecidos) se descartan.
 */
export function RichText({ children, className }: { children: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 text-base leading-7 [&_a]:font-semibold [&_a]:text-brand [&_a]:underline [&_li]:ml-5 [&_ol>li]:list-decimal [&_ul>li]:list-disc",
        className,
      )}
    >
      <Markdown
        allowedElements={[...RICH_TEXT_ALLOWED_ELEMENTS]}
        unwrapDisallowed
        urlTransform={(url) => safeLink(url) ?? ""}
        components={{
          a: ({ href, children: label }) =>
            href ? (
              <a href={href} rel="noopener noreferrer">
                {label}
              </a>
            ) : (
              <span>{label}</span>
            ),
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
