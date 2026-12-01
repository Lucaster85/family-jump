import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getBusinessName } from "@/modules/_shared/brand";
import { PageView } from "@/modules/web/components/page-view";
import { getPublishedPage } from "@/modules/web/pages";

async function load(params: Promise<{ slug: string }>) {
  await connection();
  const { slug } = await params;
  return getPublishedPage(slug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const content = await load(params);
  if (!content) return {};
  const business = await getBusinessName();
  return {
    title: `${content.page.seoTitle || content.page.title} | ${business}`,
    ...(content.page.seoDescription ? { description: content.page.seoDescription } : {}),
  };
}

/** Páginas armadas con el gestor de contenidos, por su dirección. Sin página publicada, no existe. */
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const content = await load(params);
  if (!content) notFound();
  return <PageView content={content} />;
}
