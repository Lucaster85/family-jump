import { RichText } from "@/ui";

/** Un texto legal vigente en la web (términos o privacidad). */
export function PublicLegalPage({
  name,
  versionNumber,
  publishedAt,
  content,
}: {
  name: string;
  versionNumber: number;
  publishedAt: Date | null;
  content: string;
}) {
  const date = publishedAt
    ? new Intl.DateTimeFormat("es-AR", {
        dateStyle: "long",
        timeZone: "America/Argentina/Buenos_Aires",
      }).format(publishedAt)
    : null;
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
      <h1 className="text-3xl font-extrabold tracking-tight text-brand sm:text-4xl">{name}</h1>
      <p className="text-sm text-muted-foreground">
        Versión {versionNumber}
        {date ? `, vigente desde el ${date}` : ""}
      </p>
      <RichText>{content}</RichText>
    </article>
  );
}
