import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageView } from "@/modules/web/components/page-view";
import { getPublishedPage } from "@/modules/web/pages";
import { pageMetadata } from "@/modules/web/seo";

async function load(params: Promise<{ slug: string }>) {
  await connection();
  const { slug } = await params;
  return getPublishedPage(slug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const content = await load(params);
  return content ? pageMetadata(content) : {};
}

/** Páginas armadas con el gestor de contenidos, por su dirección. Sin página publicada, no existe. */
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const content = await load(params);
  if (!content) notFound();
  return <PageView content={content} />;
}
