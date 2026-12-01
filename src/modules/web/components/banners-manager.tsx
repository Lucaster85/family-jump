"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { BANNER_PLACEMENTS, type BannerState } from "@/core/web/banners";
import type { MediaItemView } from "@/core/web/media-view";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  MediaField,
  PublicBanner,
  Select,
  StatusBadge,
  SwitchField,
  TextField,
  icons,
  useToast,
  type BannerView,
} from "@/ui";
import {
  deleteBannerAction,
  saveBannerAction,
  setBannerActiveAction,
} from "../actions/banner-actions";
import type { BannerListItem } from "../banners";

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };
const errorText = (result: Result) =>
  Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message ?? "No se pudo guardar";

const STATE: Record<
  BannerState,
  { text: string; tone: "success" | "info" | "neutral" | "warning" }
> = {
  live: { text: "Se ve ahora", tone: "success" },
  scheduled: { text: "Programado", tone: "info" },
  expired: { text: "Vencido", tone: "neutral" },
  inactive: { text: "Apagado", tone: "warning" },
};

interface Form {
  id?: string;
  title: string;
  placement: "site_top" | "home_top";
  imageDesktopId: string | null;
  imageMobileId: string | null;
  text: string;
  buttonText: string;
  buttonTarget: string;
  startsAt: string;
  endsAt: string;
  priority: string;
  active: boolean;
}

const EMPTY: Form = {
  title: "",
  placement: "site_top",
  imageDesktopId: null,
  imageMobileId: null,
  text: "",
  buttonText: "",
  buttonTarget: "",
  startsAt: "",
  endsAt: "",
  priority: "0",
  active: true,
};

const fromItem = (item: BannerListItem): Form => ({
  id: item.id,
  title: item.title,
  placement: item.placement,
  imageDesktopId: item.imageDesktopId,
  imageMobileId: item.imageMobileId,
  text: item.text,
  buttonText: item.buttonText,
  buttonTarget: item.buttonTarget,
  startsAt: item.startsAtLocal,
  endsAt: item.endsAtLocal,
  priority: String(item.priority),
  active: item.active,
});

/** Un banner para la vista previa: con las fotos del formulario (todavía sin guardar). */
function previewOf(form: Form, media: MediaItemView[]): BannerView {
  const find = (id: string | null) =>
    media.find((item) => item.id === id && item.kind === "image") ?? null;
  const desktop = find(form.imageDesktopId);
  const mobile = find(form.imageMobileId);
  return {
    text: form.text,
    buttonText: form.buttonText,
    buttonHref: form.buttonTarget,
    desktop: desktop ?? mobile,
    mobile: mobile ?? desktop,
  };
}

/**
 * Banners de la web: lista con el estado de cada uno (se ve ahora, programado, vencido o apagado) y un
 * formulario con vista previa en celular y en escritorio. Las fechas son en la hora del negocio.
 */
export function BannersManager({
  items,
  media,
  timeZone,
}: {
  items: BannerListItem[];
  media: MediaItemView[];
  timeZone: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [form, setForm] = React.useState<Form | null>(null);
  const [removing, setRemoving] = React.useState<BannerListItem | null>(null);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  const when = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat("es-AR", {
          dateStyle: "short",
          timeStyle: "short",
          timeZone,
        }).format(new Date(iso))
      : null;

  async function run(task: () => Promise<Result>, done: string, after?: () => void) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(errorText(result));
      return;
    }
    toast.show(done, "success");
    after?.();
    router.refresh();
  }

  const set = (patch: Partial<Form>) =>
    setForm((current) => (current ? { ...current, ...patch } : current));

  function save() {
    if (!form) return;
    void run(
      () =>
        saveBannerAction({
          id: form.id,
          banner: {
            title: form.title,
            placement: form.placement,
            imageDesktopId: form.imageDesktopId,
            imageMobileId: form.imageMobileId,
            text: form.text,
            buttonText: form.buttonText,
            buttonTarget: form.buttonTarget,
            startsAt: form.startsAt,
            endsAt: form.endsAt,
            priority: Number(form.priority) || 0,
            active: form.active,
          },
        }),
      "Banner guardado",
      () => setForm(null),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button
          onClick={() => {
            setError(undefined);
            setForm({ ...EMPTY });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Nuevo banner
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Todavía no hay banners"
          description="Un banner anuncia una promoción arriba de la web, con fecha de comienzo y de final."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="mr-auto">{item.title}</CardTitle>
                  <StatusBadge tone={STATE[item.state].tone}>{STATE[item.state].text}</StatusBadge>
                </div>
                <CardText className="text-sm">
                  {BANNER_PLACEMENTS.find((p) => p.value === item.placement)?.label} · Prioridad{" "}
                  {item.priority}
                </CardText>
                <CardText className="text-sm">
                  {item.startsAtIso || item.endsAtIso
                    ? `${item.startsAtIso ? `Desde ${when(item.startsAtIso)}` : "Sin fecha de comienzo"}${item.endsAtIso ? ` hasta ${when(item.endsAtIso)}` : ", sin fecha de final"}`
                    : "Sin fechas: se ve siempre que esté activo."}
                </CardText>
                <div className="overflow-hidden rounded-ui border border-border">
                  <PublicBanner
                    banner={previewOf(fromItem(item), media)}
                    layout="desktop"
                    label={`Vista previa de ${item.title}`}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setError(undefined);
                      setForm(fromItem(item));
                    }}
                  >
                    Editar
                  </Button>
                  <Button variant="outline" disabled={pending} onClick={() => setRemoving(item)}>
                    Borrar
                  </Button>
                </div>
                <SwitchField
                  id={`${uid}-active-${item.id}`}
                  label="Activo"
                  hint="Apagado, no se ve aunque esté dentro de sus fechas."
                  checked={item.active}
                  disabled={pending}
                  onCheckedChange={(active) =>
                    void run(
                      () => setBannerActiveAction({ id: item.id, active }),
                      active ? "Banner activado" : "Banner apagado",
                    )
                  }
                />
              </Card>
            </li>
          ))}
        </ul>
      )}

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title={form?.id ? "Editar banner" : "Nuevo banner"}
        footer={
          <Button disabled={pending || !form?.title.trim()} onClick={save}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-3">
            <TextField
              id={`${uid}-title`}
              label="Nombre"
              maxLength={80}
              value={form.title}
              onChange={(event) => set({ title: event.target.value })}
              hint="Solo para reconocerlo en la lista."
            />
            <Select
              id={`${uid}-placement`}
              label="Dónde se ve"
              value={form.placement}
              options={BANNER_PLACEMENTS.map((p) => ({ value: p.value, label: p.label }))}
              onChange={(event) => set({ placement: event.target.value as Form["placement"] })}
            />
            <MediaField
              id={`${uid}-desktop`}
              label="Foto para escritorio"
              kind="image"
              value={form.imageDesktopId}
              items={media}
              onChange={(value) => set({ imageDesktopId: value })}
              hint="Opcional. Mejor apaisada (ancha)."
            />
            <MediaField
              id={`${uid}-mobile`}
              label="Foto para celular"
              kind="image"
              value={form.imageMobileId}
              items={media}
              onChange={(value) => set({ imageMobileId: value })}
              hint="Opcional. Si falta una de las dos, se usa la otra."
            />
            <TextField
              id={`${uid}-text`}
              label="Texto"
              maxLength={120}
              value={form.text}
              onChange={(event) => set({ text: event.target.value })}
            />
            <TextField
              id={`${uid}-button-text`}
              label="Texto del botón"
              maxLength={30}
              value={form.buttonText}
              onChange={(event) => set({ buttonText: event.target.value })}
              hint="Opcional. Si lo completás, el botón necesita su link."
            />
            <TextField
              id={`${uid}-button-target`}
              label="Link del botón"
              inputMode="url"
              value={form.buttonTarget}
              onChange={(event) => set({ buttonTarget: event.target.value })}
              hint="Una página del sitio (como /promos) o una dirección que empiece con https://"
            />
            <TextField
              id={`${uid}-starts`}
              label="Comienza"
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => set({ startsAt: event.target.value })}
              hint={`Opcional. Hora del negocio (${timeZone}). Vacío: ya empezó.`}
            />
            <TextField
              id={`${uid}-ends`}
              label="Termina"
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => set({ endsAt: event.target.value })}
              hint="Opcional. Vacío: no termina solo."
            />
            <TextField
              id={`${uid}-priority`}
              label="Prioridad"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={form.priority}
              onChange={(event) => set({ priority: event.target.value })}
              hint="Si hay dos banners a la vez en el mismo lugar, se ve el de mayor número."
            />
            <SwitchField
              id={`${uid}-active-form`}
              label="Activo"
              checked={form.active}
              onCheckedChange={(active) => set({ active })}
            />
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold">Vista previa</p>
              <div className="mx-auto w-full max-w-xs overflow-hidden rounded-ui border border-border">
                <PublicBanner
                  banner={previewOf(form, media)}
                  layout="mobile"
                  label="Vista previa en celular"
                />
              </div>
              <div className="overflow-hidden rounded-ui border border-border">
                <PublicBanner
                  banner={previewOf(form, media)}
                  layout="desktop"
                  label="Vista previa en escritorio"
                />
              </div>
            </div>
            {error ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        title="Borrar el banner"
        message="Se borra y deja de verse en la web. No se puede deshacer."
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing)
            void run(
              () => deleteBannerAction({ id: removing.id }),
              "Banner borrado",
              () => setRemoving(null),
            );
        }}
      />
    </div>
  );
}
