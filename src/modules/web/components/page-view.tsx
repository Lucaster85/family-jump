import { PageBlocks } from "@/ui";
import type { PageContent } from "../pages";

/**
 * Una página del gestor de contenidos. Si no tiene portada, lleva el título como encabezado oculto: toda
 * página necesita un `h1` para los buscadores y los lectores de pantalla.
 */
export function PageView({ content }: { content: PageContent }) {
  const hasHero = content.blocks.some((block) => block.type === "hero");
  return (
    <>
      {hasHero ? null : <h1 className="sr-only">{content.page.title}</h1>}
      <PageBlocks blocks={content.blocks} media={content.media} context={content.context} />
    </>
  );
}
