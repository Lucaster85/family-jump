"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { MAX_NAV_ITEMS, NAV_LOCATIONS, type NavLocation } from "@/core/web/navigation";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  Select,
  StatusBadge,
  SwitchField,
  TextField,
  icons,
  useToast,
} from "@/ui";
import {
  deleteNavItemAction,
  moveNavItemAction,
  resetNavigationAction,
  saveNavItemAction,
  seedNavigationAction,
  setNavItemVisibleAction,
} from "../actions/navigation-actions";

export interface NavItemView {
  id: string;
  location: NavLocation;
  label: string;
  pageId: string | null;
  url: string | null;
  visible: boolean;
  /** A dónde lleva hoy (`null`: la página no está publicada o ya no existe, y no se muestra). */
  href: string | null;
}

export interface PageOption {
  id: string;
  title: string;
  published: boolean;
}

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };
const errorText = (result: Result) =>
  Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message ?? "No se pudo guardar";

interface Form {
  id?: string;
  location: NavLocation;
  label: string;
  kind: "page" | "url";
  pageId: string;
  url: string;
}

/**
 * Menú de la web (cabecera y pie): entradas que llevan a una página del gestor de contenidos o a una
 * dirección. Se ordenan, se ocultan y se borran. Sin entradas, la web usa su menú automático.
 */
export function NavigationManager({ items, pages }: { items: NavItemView[]; pages: PageOption[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [form, setForm] = React.useState<Form | null>(null);
  const [removing, setRemoving] = React.useState<NavItemView | null>(null);
  const [resetting, setResetting] = React.useState<NavLocation | null>(null);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function run(task: () => Promise<Result>, done?: string, after?: () => void) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      const text = errorText(result);
      setError(text);
      if (!form) toast.show(text, "error");
      return;
    }
    if (done) toast.show(done, "success");
    after?.();
    router.refresh();
  }

  const set = (patch: Partial<Form>) =>
    setForm((current) => (current ? { ...current, ...patch } : current));

  function save() {
    if (!form) return;
    void run(
      () =>
        saveNavItemAction({
          id: form.id,
          item: {
            location: form.location,
            label: form.label,
            kind: form.kind,
            pageId: form.kind === "page" ? form.pageId || null : null,
            url: form.kind === "url" ? form.url : "",
          },
        }),
      "Entrada guardada",
      () => setForm(null),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {NAV_LOCATIONS.map((place) => {
        const own = items.filter((item) => item.location === place.value);
        return (
          <Card key={place.value} className="flex flex-col gap-3">
            <CardTitle>{place.label}</CardTitle>
            {own.length === 0 ? (
              <CardText>
                Todavía no cargaste entradas: la web usa su <strong>menú automático</strong>{" "}
                (Inicio, preguntas frecuentes y contacto). Para cambiarlo, empezá desde ese menú o
                agregá las tuyas.
              </CardText>
            ) : (
              <ol className="flex flex-col gap-2">
                {own.map((item, index) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 rounded-ui border border-border p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-auto text-base font-semibold">{item.label}</p>
                      {!item.visible ? <StatusBadge tone="warning">Oculta</StatusBadge> : null}
                      {item.visible && item.href === null ? (
                        <StatusBadge tone="danger">
                          No se muestra: la página no está publicada
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.pageId
                        ? `Página: ${pages.find((p) => p.id === item.pageId)?.title ?? "(borrada)"}`
                        : `Dirección: ${item.url}`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`Subir ${item.label}`}
                        disabled={pending || index === 0}
                        onClick={() =>
                          void run(() => moveNavItemAction({ id: item.id, direction: "up" }))
                        }
                      >
                        <icons.ChevronUp className="size-5" aria-hidden />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`Bajar ${item.label}`}
                        disabled={pending || index === own.length - 1}
                        onClick={() =>
                          void run(() => moveNavItemAction({ id: item.id, direction: "down" }))
                        }
                      >
                        <icons.ChevronDown className="size-5" aria-hidden />
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setError(undefined);
                          setForm({
                            id: item.id,
                            location: item.location,
                            label: item.label,
                            kind: item.pageId ? "page" : "url",
                            pageId: item.pageId ?? "",
                            url: item.url ?? "",
                          });
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="outline"
                        disabled={pending}
                        onClick={() => setRemoving(item)}
                      >
                        Borrar
                      </Button>
                    </div>
                    <SwitchField
                      id={`${uid}-visible-${item.id}`}
                      label="Se muestra en la web"
                      checked={item.visible}
                      disabled={pending}
                      onCheckedChange={(visible) =>
                        void run(() => setNavItemVisibleAction({ id: item.id, visible }))
                      }
                    />
                  </li>
                ))}
              </ol>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={pending || own.length >= MAX_NAV_ITEMS}
                onClick={() => {
                  setError(undefined);
                  setForm({ location: place.value, label: "", kind: "page", pageId: "", url: "" });
                }}
              >
                <icons.Plus className="size-5" aria-hidden /> Agregar entrada
              </Button>
              {own.length === 0 ? (
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    void run(() => seedNavigationAction({ location: place.value }), "Menú cargado")
                  }
                >
                  Empezar con el menú automático
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() => setResetting(place.value)}
                >
                  Volver al menú automático
                </Button>
              )}
            </div>
            {own.length >= MAX_NAV_ITEMS ? (
              <CardText className="text-sm">
                Llegaste al máximo de {MAX_NAV_ITEMS} entradas.
              </CardText>
            ) : null}
          </Card>
        );
      })}

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title={form?.id ? "Editar entrada" : "Nueva entrada"}
        footer={
          <Button disabled={pending || !form?.label.trim()} onClick={save}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-3">
            <TextField
              id={`${uid}-label`}
              label="Texto"
              maxLength={40}
              value={form.label}
              onChange={(event) => set({ label: event.target.value })}
              hint="Lo que se lee en el menú."
            />
            <Select
              id={`${uid}-kind`}
              label="Lleva a"
              value={form.kind}
              options={[
                { value: "page", label: "Una página de la web" },
                { value: "url", label: "Una dirección" },
              ]}
              onChange={(event) => set({ kind: event.target.value as Form["kind"] })}
            />
            {form.kind === "page" ? (
              <Select
                id={`${uid}-page`}
                label="Página"
                placeholder="Elegí una página"
                value={form.pageId}
                options={pages.map((page) => ({
                  value: page.id,
                  label: page.published ? page.title : `${page.title} (sin publicar)`,
                }))}
                onChange={(event) => set({ pageId: event.target.value })}
                hint="Si la página no está publicada, la entrada no se muestra hasta que lo esté."
              />
            ) : (
              <TextField
                id={`${uid}-url`}
                label="Dirección"
                inputMode="url"
                value={form.url}
                onChange={(event) => set({ url: event.target.value })}
                hint="Una página del sitio (como /cumples) o una dirección que empiece con https://"
              />
            )}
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
        title="Borrar la entrada"
        message="Se saca del menú de la web."
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing)
            void run(
              () => deleteNavItemAction({ id: removing.id }),
              "Entrada borrada",
              () => setRemoving(null),
            );
        }}
      />

      <ConfirmDialog
        open={resetting !== null}
        title="Volver al menú automático"
        message="Se borran todas las entradas de este menú y la web vuelve a usar el automático (Inicio, preguntas frecuentes y contacto)."
        confirmLabel="Volver al automático"
        destructive
        pending={pending}
        onCancel={() => setResetting(null)}
        onConfirm={() => {
          if (resetting)
            void run(
              () => resetNavigationAction({ location: resetting }),
              "Menú automático",
              () => setResetting(null),
            );
        }}
      />
    </div>
  );
}
