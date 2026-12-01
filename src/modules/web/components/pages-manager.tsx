"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { slugify, type PageState } from "@/core/web/pages";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  EmptyState,
  StatusBadge,
  TextField,
  icons,
} from "@/ui";
import { createPageAction } from "../actions/page-actions";

export interface PageListItem {
  id: string;
  slug: string;
  title: string;
  isHome: boolean;
  state: PageState;
}

const STATE_LABEL: Record<PageState, { text: string; tone: "neutral" | "success" | "warning" }> = {
  draft: { text: "Sin publicar", tone: "neutral" },
  published: { text: "Publicada", tone: "success" },
  changed: { text: "Con cambios sin publicar", tone: "warning" },
};

/** Lista de las páginas de la web y alta de una nueva. Tocar una abre su editor. */
export function PagesManager({ pages }: { pages: PageListItem[] }) {
  const router = useRouter();
  const uid = React.useId();
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [slugEdited, setSlugEdited] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function create() {
    if (pending) return;
    setPending(true);
    const result = await createPageAction({ title, slug: slug || undefined });
    if (!result.ok) {
      setPending(false);
      setError(Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message);
      return;
    }
    router.push(`/admin/web/paginas/${result.data.id}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button
          onClick={() => {
            setTitle("");
            setSlug("");
            setSlugEdited(false);
            setError(undefined);
            setOpen(true);
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Nueva página
        </Button>
      </div>

      {pages.length === 0 ? (
        <EmptyState
          title="Todavía no hay páginas"
          description="Creá la primera: por ejemplo, el inicio o la página de cumpleaños."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {pages.map((page) => (
            <li key={page.id}>
              <Link href={`/admin/web/paginas/${page.id}`}>
                <Card className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="mr-auto">{page.title}</CardTitle>
                    {page.isHome ? <StatusBadge tone="info">Inicio</StatusBadge> : null}
                    <StatusBadge tone={STATE_LABEL[page.state].tone}>
                      {STATE_LABEL[page.state].text}
                    </StatusBadge>
                  </div>
                  <CardText className="text-sm">{page.isHome ? "/" : `/${page.slug}`}</CardText>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <BottomSheet
        open={open}
        onOpenChange={(next) => !next && !pending && setOpen(false)}
        title="Nueva página"
        footer={
          <Button disabled={pending || !title.trim()} onClick={() => void create()}>
            Crear
          </Button>
        }
      >
        <TextField
          id={`${uid}-title`}
          label="Título"
          maxLength={150}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (!slugEdited) setSlug(slugify(event.target.value));
          }}
        />
        <TextField
          id={`${uid}-slug`}
          label="Dirección"
          value={slug}
          onChange={(event) => {
            setSlug(event.target.value);
            setSlugEdited(true);
          }}
          hint={`Así se llega a la página: /${slug || "direccion"}`}
          error={error}
        />
      </BottomSheet>
    </div>
  );
}
