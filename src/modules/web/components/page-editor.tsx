"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BLOCK_TYPES,
  BLOCK_TYPE_LIST,
  createBlock,
  duplicateBlock,
  isBlockType,
  type Block,
  type BlockType,
} from "@/core/web/blocks";
import type { MediaItemView } from "@/core/web/media-view";
import { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from "@/core/web/seo";
import type { PageState } from "@/core/web/pages";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  MediaField,
  StatusBadge,
  SwitchField,
  TextField,
  icons,
  useToast,
} from "@/ui";
import {
  deletePageAction,
  publishPageAction,
  restoreVersionAction,
  saveDraftAction,
  unpublishPageAction,
  updatePageAction,
} from "../actions/page-actions";
import { BlockForm, type FaqSectionOption } from "./block-forms";

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };
const errorText = (result: Result) =>
  Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message ?? "No se pudo guardar";

const STATE_LABEL: Record<PageState, { text: string; tone: "neutral" | "success" | "warning" }> = {
  draft: { text: "Sin publicar", tone: "neutral" },
  published: { text: "Publicada", tone: "success" },
  changed: { text: "Con cambios sin publicar", tone: "warning" },
};

export interface VersionItem {
  id: string;
  /** ISO, para pasarlo al navegador. */
  publishedAt: string;
  note: string | null;
  author: string | null;
  current: boolean;
  blockCount: number;
}

const formatWhen = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(iso));

interface Props {
  page: {
    id: string;
    title: string;
    slug: string;
    isHome: boolean;
    state: PageState;
    seoTitle: string;
    seoDescription: string;
    seoImageId: string | null;
  };
  initialBlocks: Block[];
  media: MediaItemView[];
  faqSections: FaqSectionOption[];
  versions: VersionItem[];
}

/**
 * Editor de una página: sus datos y su lista de bloques (agregar, mover, ocultar, duplicar y borrar), con
 * guardar borrador, vista previa y publicar. Lo que se edita no cambia la web hasta publicar.
 */
export function PageEditor({ page, initialBlocks, media, faqSections, versions }: Props) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [blocks, setBlocks] = React.useState<Block[]>(initialBlocks);
  const [dirty, setDirty] = React.useState(false);
  const [title, setTitle] = React.useState(page.title);
  const [slug, setSlug] = React.useState(page.slug);
  const [isHome, setIsHome] = React.useState(page.isHome);
  const [seoTitle, setSeoTitle] = React.useState(page.seoTitle);
  const [seoDescription, setSeoDescription] = React.useState(page.seoDescription);
  const [seoImageId, setSeoImageId] = React.useState<string | null>(page.seoImageId);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<Block | null>(null);
  const [editingIsNew, setEditingIsNew] = React.useState(false);
  const [removing, setRemoving] = React.useState<Block | null>(null);
  const [confirm, setConfirm] = React.useState<"publish" | "unpublish" | "delete" | null>(null);
  const [error, setError] = React.useState<string | undefined>();
  const [detailsError, setDetailsError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [restoring, setRestoring] = React.useState<VersionItem | null>(null);

  // Avisa si se intenta salir con cambios sin guardar.
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(next: Block[]) {
    setBlocks(next);
    setDirty(true);
    setError(undefined);
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
  }

  async function run(task: () => Promise<Result>, done?: string, after?: () => void) {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(errorText(result));
      setConfirm(null);
      return false;
    }
    if (done) toast.show(done, "success");
    after?.();
    router.refresh();
    return true;
  }

  const saveDraft = () =>
    run(
      () => saveDraftAction({ id: page.id, blocks }),
      "Borrador guardado",
      () => setDirty(false),
    );

  async function saveAndPreview() {
    if (dirty && !(await saveDraft())) return;
    router.push(`/vista-previa/${page.id}`);
  }

  function saveDetails() {
    setDetailsError(undefined);
    void run(async () => {
      const result = await updatePageAction({
        id: page.id,
        title,
        slug,
        isHome,
        seoTitle,
        seoDescription,
        seoImageId,
      });
      if (!result.ok) setDetailsError(errorText(result));
      return result;
    }, "Datos guardados");
  }

  async function restore(version: VersionItem) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await restoreVersionAction({ id: page.id, versionId: version.id });
    setPending(false);
    setRestoring(null);
    if (!result.ok) {
      setError(errorText(result));
      return;
    }
    // El borrador pasa a ser la versión elegida: el editor la muestra de inmediato.
    setBlocks(result.data.blocks as Block[]);
    setDirty(false);
    const extras = [
      result.data.removedMedia > 0
        ? `Se sacaron ${result.data.removedMedia} foto(s) o video(s) que ya no están en la biblioteca.`
        : "",
      result.data.skippedBlocks > 0
        ? `${result.data.skippedBlocks} bloque(s) no se pudieron abrir.`
        : "",
    ].filter(Boolean);
    toast.show(
      ["Versión restaurada como borrador. Revisala y publicá.", ...extras].join(" "),
      "success",
    );
    router.refresh();
  }

  const editingValidation = editing
    ? isBlockType(editing.type)
      ? BLOCK_TYPES[editing.type].draft.safeParse(editing.data)
      : null
    : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={STATE_LABEL[page.state].tone}>
          {STATE_LABEL[page.state].text}
        </StatusBadge>
        {dirty ? <StatusBadge tone="warning">Cambios sin guardar</StatusBadge> : null}
      </div>

      <Card className="flex flex-col gap-3">
        <CardTitle>Datos de la página</CardTitle>
        <TextField
          id={`${uid}-title`}
          label="Título"
          maxLength={150}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextField
          id={`${uid}-slug`}
          label="Dirección"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          hint={
            isHome ? "Es la página de inicio: se ve en /" : `Así se llega a la página: /${slug}`
          }
          error={detailsError}
        />
        <SwitchField
          id={`${uid}-home`}
          label="Es la página de inicio"
          hint="Reemplaza a la portada provisoria de la web."
          checked={isHome}
          onCheckedChange={setIsHome}
        />
        <p className="pt-2 text-base font-semibold">Cómo se ve en Google y al compartir el link</p>
        <TextField
          id={`${uid}-seo-title`}
          label="Título para buscadores"
          maxLength={SEO_TITLE_MAX}
          value={seoTitle}
          onChange={(event) => setSeoTitle(event.target.value)}
          hint={`Opcional. Si lo dejás vacío se usa el título de la página. Hasta ${SEO_TITLE_MAX} caracteres.`}
        />
        <TextField
          id={`${uid}-seo-description`}
          label="Descripción para buscadores"
          maxLength={SEO_DESCRIPTION_MAX}
          value={seoDescription}
          onChange={(event) => setSeoDescription(event.target.value)}
          hint={`Opcional. Si la dejás vacía se usa el comienzo del primer texto. Hasta ${SEO_DESCRIPTION_MAX} caracteres.`}
        />
        <MediaField
          id={`${uid}-seo-image`}
          label="Imagen para compartir"
          kind="image"
          value={seoImageId}
          items={media}
          onChange={setSeoImageId}
          hint="Opcional. Es la que aparece cuando alguien comparte el link en redes o por WhatsApp."
        />
        <Button disabled={pending || !title.trim()} onClick={saveDetails}>
          Guardar datos
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Bloques</CardTitle>
        {blocks.length === 0 ? (
          <EmptyState
            title="La página está vacía"
            description="Agregá un bloque: una portada, un texto o una imagen."
          />
        ) : (
          <ol className="flex flex-col gap-2">
            {blocks.map((block, index) => {
              const definition = isBlockType(block.type) ? BLOCK_TYPES[block.type] : null;
              return (
                <li
                  key={block.id}
                  className="flex flex-col gap-2 rounded-ui border border-border p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge>{definition?.label ?? "Bloque"}</StatusBadge>
                    <p className="mr-auto min-w-0 truncate text-base font-semibold">
                      {definition?.summarize(block.data) ?? ""}
                    </p>
                    {!block.visible ? <StatusBadge tone="warning">Oculto</StatusBadge> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Subir el bloque ${index + 1}`}
                      disabled={pending || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <icons.ChevronUp className="size-5" aria-hidden />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Bajar el bloque ${index + 1}`}
                      disabled={pending || index === blocks.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <icons.ChevronDown className="size-5" aria-hidden />
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={`Editar el bloque ${index + 1}`}
                      onClick={() => {
                        setEditingIsNew(false);
                        setEditing(structuredClone(block));
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={`Duplicar el bloque ${index + 1}`}
                      onClick={() => {
                        const next = [...blocks];
                        next.splice(index + 1, 0, duplicateBlock(block));
                        update(next);
                      }}
                    >
                      Duplicar
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={`Borrar el bloque ${index + 1}`}
                      onClick={() => setRemoving(block)}
                    >
                      Borrar
                    </Button>
                  </div>
                  <SwitchField
                    id={`${uid}-visible-${block.id}`}
                    label="Se muestra en la web"
                    checked={block.visible}
                    onCheckedChange={(visible) =>
                      update(blocks.map((b) => (b.id === block.id ? { ...b, visible } : b)))
                    }
                  />
                </li>
              );
            })}
          </ol>
        )}
        <div>
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <icons.Plus className="size-5" aria-hidden /> Agregar bloque
          </Button>
        </div>
      </Card>

      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}

      <Card className="flex flex-col gap-3">
        <CardTitle>Historial de versiones</CardTitle>
        <CardText>
          Cada vez que publicás se guarda una versión. Podés volver a cualquiera: se copia al
          borrador y no cambia la web hasta que publiques.
        </CardText>
        {versions.length === 0 ? (
          <CardText>Todavía no publicaste esta página.</CardText>
        ) : (
          <ul className="flex flex-col gap-2">
            {versions.map((version) => (
              <li
                key={version.id}
                className="flex flex-col gap-2 rounded-ui border border-border p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-base font-semibold">
                    {formatWhen(version.publishedAt)}
                  </p>
                  {version.current ? <StatusBadge tone="success">En la web</StatusBadge> : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  {version.author ? `Publicada por ${version.author}` : "Publicada"} ·{" "}
                  {version.blockCount} bloque{version.blockCount === 1 ? "" : "s"}
                </p>
                {version.note ? <p className="text-base">{version.note}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/vista-previa/${page.id}?version=${version.id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-ui border border-border px-4 text-base font-semibold hover:bg-muted"
                  >
                    Ver esta versión
                  </a>
                  <Button
                    variant="outline"
                    disabled={pending}
                    aria-label={`Volver a la versión del ${formatWhen(version.publishedAt)}`}
                    onClick={() => setRestoring(version)}
                  >
                    Volver a esta versión
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="sticky bottom-20 z-20 flex flex-wrap gap-2 rounded-ui border border-border bg-background p-3 shadow-lg md:bottom-4">
        <Button variant="outline" disabled={pending || !dirty} onClick={() => void saveDraft()}>
          Guardar borrador
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => void saveAndPreview()}>
          Vista previa
        </Button>
        <Button disabled={pending} onClick={() => setConfirm("publish")}>
          Publicar
        </Button>
        {page.state !== "draft" ? (
          <Button variant="ghost" disabled={pending} onClick={() => setConfirm("unpublish")}>
            Sacar de la web
          </Button>
        ) : null}
        <Button
          variant="ghost"
          className="text-danger"
          disabled={pending}
          onClick={() => setConfirm("delete")}
        >
          Borrar página
        </Button>
      </div>

      <BottomSheet
        open={adding}
        onOpenChange={setAdding}
        title="Agregar un bloque"
        description="Elegí qué querés mostrar."
      >
        <ul className="flex flex-col gap-2">
          {BLOCK_TYPE_LIST.map((entry) => (
            <li key={entry.type}>
              <button
                type="button"
                className="flex w-full flex-col items-start gap-1 rounded-ui border border-border p-3 text-left hover:bg-muted"
                onClick={() => {
                  const block = createBlock(entry.type as BlockType);
                  setAdding(false);
                  setEditingIsNew(true);
                  setEditing(block);
                }}
              >
                <span className="text-lg font-semibold">{entry.label}</span>
                <span className="text-sm text-muted-foreground">{entry.description}</span>
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>

      <BottomSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={
          editing && isBlockType(editing.type)
            ? `${editingIsNew ? "Nuevo bloque" : "Editar"}: ${BLOCK_TYPES[editing.type].label}`
            : "Bloque"
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button
              disabled={editingValidation !== null && !editingValidation.success}
              onClick={() => {
                if (!editing) return;
                const next = editingIsNew
                  ? [...blocks, editing]
                  : blocks.map((b) => (b.id === editing.id ? editing : b));
                update(next);
                setEditing(null);
              }}
            >
              Listo
            </Button>
          </>
        }
      >
        {editing ? (
          <>
            <BlockForm
              type={editing.type}
              idPrefix={`${uid}-block`}
              data={editing.data}
              media={media}
              faqSections={faqSections}
              onChange={(data) => setEditing({ ...editing, data })}
            />
            {editingValidation && !editingValidation.success ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {editingValidation.error.issues[0]?.message}
              </p>
            ) : null}
            <CardText className="text-sm">
              Lo que cargues se guarda con el borrador y no cambia la web hasta que publiques.
            </CardText>
          </>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        title="Borrar el bloque"
        message="Se saca de la página. Si todavía no guardaste el borrador, podés volver a abrir la página para recuperarlo."
        confirmLabel="Borrar"
        destructive
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) update(blocks.filter((b) => b.id !== removing.id));
          setRemoving(null);
        }}
      />

      <ConfirmDialog
        open={restoring !== null}
        title="Volver a esta versión"
        message={`Se copia la versión del ${restoring ? formatWhen(restoring.publishedAt) : ""} al borrador y se reemplaza el borrador actual${dirty ? ", incluidos los cambios que no guardaste" : ""}. La web no cambia hasta que publiques.`}
        confirmLabel="Volver a esta versión"
        pending={pending}
        onCancel={() => setRestoring(null)}
        onConfirm={() => {
          if (restoring) void restore(restoring);
        }}
      />

      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm === "publish"
            ? "Publicar la página"
            : confirm === "unpublish"
              ? "Sacar la página de la web"
              : "Borrar la página"
        }
        message={
          confirm === "publish"
            ? "Lo que ves acá pasa a verse en la web ahora."
            : confirm === "unpublish"
              ? "La página deja de verse en la web. Podés volver a publicarla cuando quieras."
              : "Se borra la página con todo su historial y no se puede deshacer."
        }
        confirmLabel={
          confirm === "publish" ? "Publicar" : confirm === "unpublish" ? "Sacar" : "Borrar"
        }
        destructive={confirm === "delete"}
        pending={pending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === "publish")
            void run(
              () =>
                publishPageAction({
                  id: page.id,
                  blocks,
                  // Sin nota nueva se conserva la del borrador (por ejemplo, la de una restauración).
                  note: note.trim() || undefined,
                }),
              "Página publicada",
              () => {
                setDirty(false);
                setNote("");
                setConfirm(null);
              },
            );
          if (confirm === "unpublish")
            void run(
              () => unpublishPageAction({ id: page.id }),
              "La página ya no se ve en la web",
              () => setConfirm(null),
            );
          if (confirm === "delete")
            void run(
              () => deletePageAction({ id: page.id }),
              "Página borrada",
              () => router.push("/admin/web/paginas"),
            );
        }}
      >
        {confirm === "publish" ? (
          <TextField
            id={`${uid}-note`}
            label="Nota para el historial (opcional)"
            maxLength={200}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            hint="Por ejemplo: «Nuevos precios de verano»."
          />
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
