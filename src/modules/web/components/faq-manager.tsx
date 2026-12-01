"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import type { FaqEntry, FaqSection } from "@/core/web/faq-view";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  RichTextField,
  StatusBadge,
  SwitchField,
  TextField,
  icons,
  useToast,
} from "@/ui";
import {
  createFaqItemAction,
  createFaqSectionAction,
  deleteFaqItemAction,
  deleteFaqSectionAction,
  moveFaqItemAction,
  moveFaqSectionAction,
  renameFaqSectionAction,
  setFaqItemVisibleAction,
  setFaqSectionVisibleAction,
  updateFaqItemAction,
} from "../actions/faq-actions";

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };
type Sheet =
  | { kind: "section"; section?: FaqSection }
  | { kind: "item"; section: FaqSection; entry?: FaqEntry }
  | null;
type Removing = { kind: "section"; section: FaqSection } | { kind: "item"; entry: FaqEntry } | null;

/**
 * Pantalla simple para las preguntas frecuentes de la web: todas juntas (las nuestras y las del local),
 * ordenadas como se ven. Cada pregunta se puede subir, bajar y ocultar; las del local, además, se editan
 * y se borran. Las secciones también se ordenan y se renombran.
 */
export function FaqManager({ sections }: { sections: FaqSection[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [sheet, setSheet] = React.useState<Sheet>(null);
  const [removing, setRemoving] = React.useState<Removing>(null);
  const [name, setName] = React.useState("");
  const [question, setQuestion] = React.useState("");
  const [answer, setAnswer] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function run(task: () => Promise<Result>, done?: string) {
    if (pending) return;
    setPending(true);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      // Un error de un campo (por ejemplo, un link no válido) es más claro que el mensaje general.
      const text = Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message;
      setError(text);
      // Con el formulario abierto el error se ve ahí; fuera de él, en un aviso.
      if (!sheet) toast.show(text ?? "No se pudo guardar", "error");
      return;
    }
    if (done) toast.show(done, "success");
    setSheet(null);
    setRemoving(null);
    setError(undefined);
    router.refresh();
  }

  function open(next: Sheet) {
    setError(undefined);
    if (next?.kind === "section") setName(next.section?.name ?? "");
    if (next?.kind === "item") {
      setQuestion(next.entry?.question ?? "");
      setAnswer(next.entry?.answer ?? "");
    }
    setSheet(next);
  }

  function save() {
    if (!sheet) return;
    if (sheet.kind === "section") {
      const section = sheet.section;
      return run(
        () =>
          section
            ? renameFaqSectionAction({ id: section.id, name })
            : createFaqSectionAction({ name }),
        "Guardado",
      );
    }
    const entry = sheet.entry;
    return run(
      () =>
        entry
          ? updateFaqItemAction({ id: entry.id, question, answer })
          : createFaqItemAction({ sectionId: sheet.section.id, question, answer }),
      "Guardado",
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button onClick={() => open({ kind: "section" })}>
          <icons.Plus className="size-5" aria-hidden /> Agregar sección
        </Button>
      </div>

      {sections.length === 0 ? (
        <EmptyState
          title="Todavía no hay preguntas"
          description="Agregá una sección y sus preguntas: es lo que se ve en la web."
        />
      ) : null}

      {sections.map((section, sectionIndex) => (
        <Card key={section.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="mr-auto">{section.name}</CardTitle>
            {section.systemKey ? <StatusBadge>Del sistema</StatusBadge> : null}
            {!section.visible ? <StatusBadge tone="warning">Oculta</StatusBadge> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={`Subir la sección ${section.name}`}
              disabled={pending || sectionIndex === 0}
              onClick={() => run(() => moveFaqSectionAction({ id: section.id, direction: "up" }))}
            >
              <icons.ChevronUp className="size-5" aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Bajar la sección ${section.name}`}
              disabled={pending || sectionIndex === sections.length - 1}
              onClick={() => run(() => moveFaqSectionAction({ id: section.id, direction: "down" }))}
            >
              <icons.ChevronDown className="size-5" aria-hidden />
            </Button>
            <Button variant="outline" onClick={() => open({ kind: "section", section })}>
              Renombrar
            </Button>
            {!section.systemKey && section.entries.length === 0 ? (
              <Button variant="outline" onClick={() => setRemoving({ kind: "section", section })}>
                Borrar
              </Button>
            ) : null}
          </div>
          <SwitchField
            id={`${uid}-section-${section.id}`}
            label="Se muestra en la web"
            checked={section.visible}
            disabled={pending}
            onCheckedChange={(visible) =>
              run(() => setFaqSectionVisibleAction({ id: section.id, visible }))
            }
          />

          <ul className="flex flex-col gap-2">
            {section.entries.map((entry, index) => (
              <li
                key={entry.id}
                className="flex flex-col gap-2 rounded-ui border border-border p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-base font-semibold">{entry.question}</p>
                  {entry.source === "system" ? <StatusBadge>Del sistema</StatusBadge> : null}
                  {!entry.visible ? <StatusBadge tone="warning">Oculta</StatusBadge> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Subir ${entry.question}`}
                    disabled={pending || index === 0}
                    onClick={() => run(() => moveFaqItemAction({ id: entry.id, direction: "up" }))}
                  >
                    <icons.ChevronUp className="size-5" aria-hidden />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Bajar ${entry.question}`}
                    disabled={pending || index === section.entries.length - 1}
                    onClick={() =>
                      run(() => moveFaqItemAction({ id: entry.id, direction: "down" }))
                    }
                  >
                    <icons.ChevronDown className="size-5" aria-hidden />
                  </Button>
                  {entry.source === "local" ? (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => open({ kind: "item", section, entry })}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setRemoving({ kind: "item", entry })}
                      >
                        Borrar
                      </Button>
                    </>
                  ) : null}
                </div>
                <SwitchField
                  id={`${uid}-item-${entry.id}`}
                  label="Se muestra en la web"
                  checked={entry.visible}
                  disabled={pending}
                  onCheckedChange={(visible) =>
                    run(() => setFaqItemVisibleAction({ id: entry.id, visible }))
                  }
                />
              </li>
            ))}
            {section.entries.length === 0 ? (
              <li>
                <CardText>Esta sección todavía no tiene preguntas.</CardText>
              </li>
            ) : null}
          </ul>

          <div>
            <Button variant="secondary" onClick={() => open({ kind: "item", section })}>
              <icons.Plus className="size-5" aria-hidden /> Agregar pregunta
            </Button>
          </div>
        </Card>
      ))}

      <BottomSheet
        open={sheet !== null}
        onOpenChange={(next) => !next && !pending && setSheet(null)}
        title={
          sheet?.kind === "section"
            ? sheet.section
              ? "Renombrar sección"
              : "Nueva sección"
            : sheet?.entry
              ? "Editar pregunta"
              : "Nueva pregunta"
        }
        footer={
          <Button
            disabled={
              pending ||
              (sheet?.kind === "section" ? !name.trim() : !question.trim() || !answer.trim())
            }
            onClick={save}
          >
            Guardar
          </Button>
        }
      >
        {sheet?.kind === "section" ? (
          <TextField
            id={`${uid}-name`}
            label="Nombre de la sección"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={error}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <TextField
              id={`${uid}-question`}
              label="Pregunta"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
            />
            <RichTextField
              id={`${uid}-answer`}
              label="Respuesta"
              value={answer}
              onChange={setAnswer}
              error={error}
              hint="Podés usar negrita, listas y links."
            />
          </div>
        )}
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        title={removing?.kind === "section" ? "Borrar la sección" : "Borrar la pregunta"}
        message="Se borra de la web y no se puede deshacer."
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          const target = removing;
          void run(
            () =>
              target.kind === "section"
                ? deleteFaqSectionAction({ id: target.section.id })
                : deleteFaqItemAction({ id: target.entry.id }),
            "Borrado",
          );
        }}
      />
    </div>
  );
}
