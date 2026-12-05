"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  choicesLabel,
  describeBundle,
  describeOption,
  MAX_GROUPS,
  MAX_OPTIONS,
  QUANTITY_BASIS_LABELS,
  type BundleType,
} from "@/core/catalog/bundles";
import { isZeroMoney } from "@/core/money";
import type { QuantityBasis } from "@/core/pricing/bundles";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  ConfirmDialog,
  EmptyState,
  LookupSelect,
  MoneyField,
  ReorderButtons,
  Select,
  StatusBadge,
  TextField,
  icons,
  moveItem,
  useToast,
} from "@/ui";
import {
  archiveBundleGroupAction,
  archiveBundleOptionAction,
  reorderBundleGroupsAction,
  reorderBundleOptionsAction,
  saveBundleGroupAction,
  saveBundleOptionAction,
} from "../actions/bundle-actions";

export interface BundleOptionView {
  id: string;
  productId: string;
  productName: string;
  productArchived: boolean;
  productVariantId: string | null;
  variantName: string | null;
  quantity: string;
  quantityBasis: QuantityBasis;
  surcharge: string;
  isDefault: boolean;
}

export interface BundleGroupView {
  id: string;
  name: string;
  minChoices: number;
  maxChoices: number;
  options: BundleOptionView[];
}

type Result = { ok: true } | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

interface OptionForm {
  productId: string | null;
  productName: string;
  productVariantId: string;
  quantity: string;
  quantityBasis: QuantityBasis;
  surcharge: string;
  isDefault: boolean;
}

type Sheet =
  | { kind: "group"; groupId?: string; name: string; min: number; max: number; option: OptionForm }
  | { kind: "included"; option: OptionForm }
  | { kind: "option"; groupId: string; optionId?: string; option: OptionForm };

type Archiving =
  | { kind: "group"; id: string; name: string }
  | { kind: "option"; groupId: string; id: string; name: string };

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    value: String(from + i),
    label: String(from + i),
  }));

/**
 * Pestaña Contenido de un combo o un paquete (paso CA3): el contenido en una frase y una tarjeta por
 * grupo con sus opciones. "Agregar algo incluido" es el atajo de un grupo de una opción, 1 y 1.
 */
export function BundleContent({
  productId,
  type,
  groups,
  variantsByProduct,
  optionCodes,
}: {
  productId: string;
  type: BundleType;
  groups: BundleGroupView[];
  variantsByProduct: Record<string, { id: string; name: string }[]>;
  /** Tipos de producto que pueden ser opción (con los módulos prendidos). */
  optionCodes: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [sheet, setSheet] = React.useState<Sheet | null>(null);
  const [archiving, setArchiving] = React.useState<Archiving | null>(null);

  const defaultBasis: QuantityBasis = type === "combo" ? "per_unit" : "per_person";
  const emptyOption = (isDefault = false): OptionForm => ({
    productId: null,
    productName: "",
    productVariantId: "",
    quantity: "1",
    quantityBasis: defaultBasis,
    surcharge: "",
    isDefault,
  });

  async function run(task: () => Promise<Result>, done?: string) {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      // El primer dato que no es válido, con su mensaje (la cantidad, el recargo…).
      const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
      setError(first ?? result.message);
      return false;
    }
    if (done) toast.show(done, "success");
    router.refresh();
    return true;
  }

  const optionPayload = (option: OptionForm) => ({
    productId: option.productId ?? "",
    productVariantId: option.productVariantId || null,
    quantity: option.quantity.trim().replace(",", "."),
    quantityBasis: type === "combo" ? ("per_unit" as const) : option.quantityBasis,
    surcharge: option.surcharge,
    isDefault: option.isDefault,
  });

  async function save() {
    if (!sheet) return;
    let ok = false;
    if (sheet.kind === "included") {
      ok = await run(
        () =>
          saveBundleGroupAction({
            productId,
            group: {
              name: sheet.option.productName.slice(0, 60) || "Incluido",
              minChoices: 1,
              maxChoices: 1,
            },
            firstOption: { ...optionPayload(sheet.option), isDefault: true },
          }),
        "Agregado",
      );
    } else if (sheet.kind === "group") {
      ok = await run(
        () =>
          saveBundleGroupAction({
            productId,
            id: sheet.groupId,
            group: { name: sheet.name, minChoices: sheet.min, maxChoices: sheet.max },
            firstOption: sheet.groupId ? undefined : optionPayload(sheet.option),
          }),
        "Grupo guardado",
      );
    } else {
      ok = await run(
        () =>
          saveBundleOptionAction({
            productId,
            groupId: sheet.groupId,
            id: sheet.optionId,
            option: optionPayload(sheet.option),
          }),
        "Opción guardada",
      );
    }
    if (ok) setSheet(null);
  }

  async function archive() {
    if (!archiving) return;
    const ok = await run(
      () =>
        archiving.kind === "group"
          ? archiveBundleGroupAction({ productId, id: archiving.id })
          : archiveBundleOptionAction({ productId, groupId: archiving.groupId, id: archiving.id }),
      "Sacado",
    );
    if (ok) setArchiving(null);
  }

  const summary = describeBundle(
    groups.map((group) => ({
      ...group,
      options: group.options.map((o) => ({ ...o, productName: o.productName })),
    })),
    type,
  );
  const optionFields = (option: OptionForm, set: (patch: Partial<OptionForm>) => void) => {
    const variants = option.productId ? (variantsByProduct[option.productId] ?? []) : [];
    return (
      <>
        <LookupSelect
          id={`${uid}-product`}
          label="Producto"
          lookupKey="products"
          codes={optionCodes}
          excludeIds={[productId]}
          required
          value={option.productId}
          initialLabel={option.productName}
          placeholder="Elegí un producto"
          onChange={(value, item) =>
            set({ productId: value, productName: item?.name ?? "", productVariantId: "" })
          }
        />
        {variants.length > 0 ? (
          <Select
            id={`${uid}-variant`}
            label="Variante"
            placeholder="Se elige al vender o al entregar"
            options={variants.map((v) => ({ value: v.id, label: v.name }))}
            value={option.productVariantId}
            onChange={(event) => set({ productVariantId: event.target.value })}
          />
        ) : null}
        <TextField
          id={`${uid}-quantity`}
          label="Cantidad"
          inputMode="decimal"
          value={option.quantity}
          onChange={(event) => set({ quantity: event.target.value })}
          hint={type === "combo" ? "Por cada combo." : undefined}
        />
        {type === "event_package" ? (
          <Select
            id={`${uid}-basis`}
            label="Cuenta"
            options={(["per_person", "per_event"] as const).map((basis) => ({
              value: basis,
              label: QUANTITY_BASIS_LABELS[basis],
            }))}
            value={option.quantityBasis}
            onChange={(event) => set({ quantityBasis: event.target.value as QuantityBasis })}
            hint="Por persona: una pizza por invitado. Por evento: un animador por festejo."
          />
        ) : null}
        <MoneyField
          id={`${uid}-surcharge`}
          label="Recargo"
          value={option.surcharge}
          placeholder="0,00"
          hint="Opcional. Lo que se suma al precio si se elige esta opción, con IVA incluido."
          onChange={(surcharge) => set({ surcharge })}
        />
      </>
    );
  };

  const setOption = (patch: Partial<OptionForm>) =>
    setSheet((current) =>
      current ? { ...current, option: { ...current.option, ...patch } } : current,
    );

  return (
    <div className="flex flex-col gap-4">
      {summary ? <p className="text-lg font-medium">{summary}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={groups.length >= MAX_GROUPS}
          onClick={() => {
            setError(undefined);
            setSheet({ kind: "group", name: "", min: 1, max: 1, option: emptyOption(true) });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Agregar grupo
        </Button>
        <Button
          variant="secondary"
          disabled={groups.length >= MAX_GROUPS}
          onClick={() => {
            setError(undefined);
            setSheet({ kind: "included", option: emptyOption(true) });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Agregar algo incluido
        </Button>
      </div>
      {error && !sheet && !archiving ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      {groups.length === 0 ? (
        <EmptyState
          title="Todavía no tiene contenido"
          description={
            type === "combo"
              ? "Sumá lo que trae el combo: algo incluido (por ejemplo, el salto) o un grupo para elegir (por ejemplo, la bebida)."
              : "Sumá lo que incluye el paquete: la comida para elegir, el animador por evento, los extras."
          }
        />
      ) : null}
      <ol className="flex flex-col gap-3">
        {groups.map((group, index) => {
          const defaults = group.options.filter((o) => o.isDefault).length;
          const discontinued = group.options.some((o) => o.productArchived);
          return (
            <li key={group.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="mr-auto break-words">{group.name}</CardTitle>
                  <StatusBadge>{choicesLabel(group)}</StatusBadge>
                </div>
                {discontinued ? (
                  <StatusBadge tone="danger" className="self-start">
                    Una opción ya no se vende
                  </StatusBadge>
                ) : null}
                {defaults < group.minChoices ? (
                  <CardText className="text-sm">
                    Conviene marcar {group.minChoices} por defecto: es lo que se propone al vender.
                  </CardText>
                ) : null}
                <ul className="flex flex-col gap-2">
                  {group.options.map((option, optionIndex) => {
                    const name = describeOption(option, type);
                    return (
                      <li
                        key={option.id}
                        className="flex flex-col gap-2 rounded-ui border border-border p-3"
                      >
                        <p className="break-words text-base">
                          {name}
                          {option.variantName ? ` · ${option.variantName}` : ""}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {option.isDefault ? (
                            <StatusBadge tone="info">Por defecto</StatusBadge>
                          ) : null}
                          {option.productArchived ? (
                            <StatusBadge tone="danger">Ya no se vende</StatusBadge>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <ReorderButtons
                            name={option.productName}
                            index={optionIndex}
                            count={group.options.length}
                            disabled={pending}
                            onMove={(direction) =>
                              void run(() =>
                                reorderBundleOptionsAction({
                                  productId,
                                  groupId: group.id,
                                  ids: moveItem(group.options, optionIndex, direction).map(
                                    (o) => o.id,
                                  ),
                                }),
                              )
                            }
                          />
                          <Button
                            variant="outline"
                            aria-label={`Editar ${option.productName}`}
                            onClick={() => {
                              setError(undefined);
                              setSheet({
                                kind: "option",
                                groupId: group.id,
                                optionId: option.id,
                                option: {
                                  productId: option.productId,
                                  productName: option.productName,
                                  productVariantId: option.productVariantId ?? "",
                                  quantity: option.quantity.replace(/\.?0+$/, ""),
                                  quantityBasis: option.quantityBasis,
                                  surcharge: isZeroMoney(option.surcharge) ? "" : option.surcharge,
                                  isDefault: option.isDefault,
                                },
                              });
                            }}
                          >
                            Editar
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label={`Quitar ${option.productName}`}
                            onClick={() => {
                              setError(undefined);
                              setArchiving({
                                kind: "option",
                                groupId: group.id,
                                id: option.id,
                                name: option.productName,
                              });
                            }}
                          >
                            Quitar
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  <ReorderButtons
                    name={`el grupo ${group.name}`}
                    index={index}
                    count={groups.length}
                    disabled={pending}
                    onMove={(direction) =>
                      void run(() =>
                        reorderBundleGroupsAction({
                          productId,
                          ids: moveItem(groups, index, direction).map((g) => g.id),
                        }),
                      )
                    }
                  />
                  <Button
                    variant="outline"
                    disabled={group.options.length >= MAX_OPTIONS}
                    aria-label={`Agregar opción a ${group.name}`}
                    onClick={() => {
                      setError(undefined);
                      setSheet({ kind: "option", groupId: group.id, option: emptyOption() });
                    }}
                  >
                    Agregar opción
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={`Editar el grupo ${group.name}`}
                    onClick={() => {
                      setError(undefined);
                      setSheet({
                        kind: "group",
                        groupId: group.id,
                        name: group.name,
                        min: group.minChoices,
                        max: group.maxChoices,
                        option: emptyOption(),
                      });
                    }}
                  >
                    Editar grupo
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={`Archivar el grupo ${group.name}`}
                    onClick={() => {
                      setError(undefined);
                      setArchiving({ kind: "group", id: group.id, name: group.name });
                    }}
                  >
                    Archivar
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      <BottomSheet
        open={sheet !== null}
        onOpenChange={(open) => !open && !pending && setSheet(null)}
        title={
          sheet?.kind === "included"
            ? "Agregar algo incluido"
            : sheet?.kind === "group"
              ? sheet.groupId
                ? "Editar grupo"
                : "Nuevo grupo"
              : sheet?.optionId
                ? "Editar opción"
                : "Nueva opción"
        }
        footer={
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        }
      >
        {sheet ? (
          <div className="flex flex-col gap-3">
            {sheet.kind === "group" ? (
              <>
                <TextField
                  id={`${uid}-group-name`}
                  label="Nombre del grupo"
                  maxLength={60}
                  required
                  value={sheet.name}
                  hint="Por ejemplo, «Principal», «Bebida» o «Extras»."
                  onChange={(event) => setSheet({ ...sheet, name: event.target.value })}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Select
                    id={`${uid}-min`}
                    label="Elegir como mínimo"
                    options={range(0, MAX_OPTIONS)}
                    value={String(sheet.min)}
                    onChange={(event) => setSheet({ ...sheet, min: Number(event.target.value) })}
                  />
                  <Select
                    id={`${uid}-max`}
                    label="Como máximo"
                    options={range(1, MAX_OPTIONS)}
                    value={String(sheet.max)}
                    onChange={(event) => setSheet({ ...sheet, max: Number(event.target.value) })}
                  />
                </div>
                {!sheet.groupId ? (
                  <>
                    <p className="text-base font-semibold">Primera opción</p>
                    {optionFields(sheet.option, setOption)}
                    <CheckboxField
                      id={`${uid}-default`}
                      label="Por defecto"
                      checked={sheet.option.isDefault}
                      onCheckedChange={(isDefault) => setOption({ isDefault })}
                    />
                  </>
                ) : null}
              </>
            ) : (
              <>
                {optionFields(sheet.option, setOption)}
                {sheet.kind === "option" ? (
                  <CheckboxField
                    id={`${uid}-default`}
                    label="Por defecto"
                    hint="Lo que se propone al vender, si no se elige otra cosa."
                    checked={sheet.option.isDefault}
                    onCheckedChange={(isDefault) => setOption({ isDefault })}
                  />
                ) : null}
              </>
            )}
            {error ? (
              <p role="alert" className="text-base font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={archiving !== null}
        title={
          archiving?.kind === "group"
            ? `Archivar el grupo «${archiving.name}»`
            : `Quitar «${archiving?.name ?? ""}»`
        }
        message={
          archiving?.kind === "group"
            ? "El grupo y sus opciones dejan de estar en el contenido. Lo que ya se vendió no cambia."
            : "Deja de ser una opción del grupo. Lo que ya se vendió no cambia."
        }
        confirmLabel={archiving?.kind === "group" ? "Archivar" : "Quitar"}
        pending={pending}
        onConfirm={() => void archive()}
        onCancel={() => setArchiving(null)}
      >
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
