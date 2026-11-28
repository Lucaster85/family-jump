import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Markdown from "react-markdown";
import { getCurrentStaff } from "@/modules/staff-auth/server";
import { getHelpTopic, readHelpTopic } from "@/modules/help/load";
import { PageHeader } from "@/ui";

export const metadata = { title: "Ayuda" };

export default async function HelpTopicPage({ params }: { params: Promise<{ tema: string }> }) {
  // La ayuda no filtra por rol, pero sí pide estar adentro del sistema.
  if (!(await getCurrentStaff())) redirect("/admin/ingresar");
  const { tema } = await params;
  const topic = getHelpTopic(tema);
  if (!topic) notFound();
  const body = await readHelpTopic(topic);
  return (
    <>
      <PageHeader title={topic.title} description={topic.category} />
      <article className="flex max-w-2xl flex-col gap-3 text-base leading-7 [&_h1]:hidden [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-decimal [&_ul>li]:list-disc [&_a]:text-brand [&_strong]:font-semibold">
        <Markdown>{body}</Markdown>
      </article>
      <p className="pt-6">
        <Link href="/admin/ayuda" className="font-medium text-brand">
          Volver a la ayuda
        </Link>
      </p>
    </>
  );
}
