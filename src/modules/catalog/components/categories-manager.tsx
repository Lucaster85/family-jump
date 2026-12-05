"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  ReorderButtons,
  Select,
  Tabs,
  TextField,
  icons,
  moveItem,
  useToast,
  type ReorderDirection,
} from "@/ui";
import {
  archiveBusinessUnitAction,
  archiveCategoryAction,
  reorderBusinessUnitsAction,
  reorderCategoriesAction,
  saveBusinessUnitAction,
  saveCategoryAction,
} from "../actions/category-actions";

export interface CategoryView {
  id: string;
  name: string;
  parentId: string | null;
  defaultBusinessUnitId: string | null;
}

export interface CategoryTreeView extends CategoryView {
  children: CategoryView[];
}

export interface BusinessUnitView {
  id: string;
  name: string;
}

type Result = { ok: true } | { ok: false; message: string };

interface CategoryForm {
  id?: string;
  name: string;
  parentId: string;
  defaultBusinessUnitId: string;
  /** Si ya tiene subcategorías, no puede pasar a ser una (dos niveles como máximo). */
  hasChildren: boolean;
}

interface UnitForm {
  id?: string;
  name: string;
}

type Archiving =
  { kind: "category"; id: string; name: string } | { kind: "unit"; id: string; name: string };

/**
 * Unidades de negocio y categorías (plan de la etapa 3, paso CA1): dos pestañas. Cada lista se ordena
 * con `ReorderButtons`; editar y agregar abren un panel inferior.
 */
export function CategoriesManager({
  tree,
  units,
}: {
  tree: CategoryTreeView[];
  units: BusinessUnitView[];
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [pending, setPending] = React.useState(false);
  const [categoryForm, setCategoryForm] = React.useState<CategoryForm | null>(null);
  const [unitForm, setUnitForm] = React.useState<UnitForm | null>(null);
  const [archiving, setArchiving] = React.useState<Archiving | null>(null);
  const [error, setError] = React.useState<string>();

  const unitName = (id: string | null) => units.find((unit) => unit.id === id)?.name;

  async function run(task: () => Promise<Result>, done?: string): Promise<boolean> {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    if (done) toast.show(done, "success");
    router.refresh();
    return true;
  }

  /** Mover dentro de una lista: se guarda la lista completa en el orden nuevo. */
  async function reorder(
    list: readonly { id: string }[],
    index: number,
    direction: ReorderDirection,
    save: (ids: string[]) => Promise<Result>,
  ) {
    const ids = moveItem(list, index, direction).map((item) => item.id);
    await run(() => save(ids));
  }

  function openCategory(form: Omit<CategoryForm, "hasChildren"> & { hasChildren?: boolean }) {
    setError(undefined);
    setCategoryForm({ hasChildren: false, ...form });
  }

  async function saveCategory() {
    if (!categoryForm) return;
    const ok = await run(
      () =>
        saveCategoryAction({
          id: categoryForm.id,
          category: {
            name: categoryForm.name,
            parentId: categoryForm.parentId || null,
            defaultBusinessUnitId: categoryForm.defaultBusinessUnitId || null,
          },
        }),
      categoryForm.id ? "Categoría guardada" : "Categoría agregada",
    );
    if (ok) setCategoryForm(null);
  }

  async function saveUnit() {
    if (!unitForm) return;
    const ok = await run(
      () => saveBusinessUnitAction({ id: unitForm.id, unit: { name: unitForm.name } }),
      unitForm.id ? "Unidad guardada" : "Unidad agregada",
    );
    if (ok) setUnitForm(null);
  }

  async function archive() {
    if (!archiving) return;
    const ok = await run(
      () =>
        archiving.kind === "category"
          ? archiveCategoryAction({ id: archiving.id })
          : archiveBusinessUnitAction({ id: archiving.id }),
      archiving.kind === "category" ? "Categoría archivada" : "Unidad archivada",
    );
    if (ok) setArchiving(null);
  }

  const parentOptions = tree
    .filter((category) => category.id !== categoryForm?.id)
    .map((category) => ({ value: category.id, label: category.name }));
  const unitOptions = units.map((unit) => ({ value: unit.id, label: unit.name }));
  const errorLine =
    error && !categoryForm && !unitForm && !archiving ? (
      <p role="alert" className="text-base font-medium text-danger">
        {error}
      </p>
    ) : null;

  const categoriesTab = (
    <div className="flex flex-col gap-4">
      <div>
        <Button onClick={() => openCategory({ name: "", parentId: "", defaultBusinessUnitId: "" })}>
          <icons.Plus className="size-5" aria-hidden /> Nueva categoría
        </Button>
      </div>
      {errorLine}
      {tree.length === 0 ? (
        <EmptyState
          title="Todavía no hay categorías"
          description="Por ejemplo, «Entradas», «Tienda» o «Cumpleaños». Adentro de cada una podés armar subcategorías."
        />
      ) : null}
      <ol className="flex flex-col gap-3">
        {tree.map((category, index) => (
          <li key={category.id}>
            <Card className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle className="break-words">{category.name}</CardTitle>
                {unitName(category.defaultBusinessUnitId) ? (
                  <CardText className="text-sm">
                    Unidad: {unitName(category.defaultBusinessUnitId)}
                  </CardText>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ReorderButtons
                  name={category.name}
                  index={index}
                  count={tree.length}
                  disabled={pending}
                  onMove={(direction) =>
                    void reorder(tree, index, direction, (ids) =>
                      reorderCategoriesAction({ parentId: null, ids }),
                    )
                  }
                />
                <Button
                  variant="outline"
                  aria-label={`Editar ${category.name}`}
                  onClick={() =>
                    openCategory({
                      id: category.id,
                      name: category.name,
                      parentId: "",
                      defaultBusinessUnitId: category.defaultBusinessUnitId ?? "",
                      hasChildren: category.children.length > 0,
                    })
                  }
                >
                  Editar
                </Button>
                <Button
                  variant="outline"
                  aria-label={`Agregar subcategoría a ${category.name}`}
                  onClick={() =>
                    openCategory({
                      name: "",
                      parentId: category.id,
                      defaultBusinessUnitId: category.defaultBusinessUnitId ?? "",
                    })
                  }
                >
                  <icons.Plus className="size-5" aria-hidden /> Agregar subcategoría
                </Button>
              </div>
              {category.children.length > 0 ? (
                <ol
                  className="flex flex-col gap-2 border-l-2 border-border pl-3"
                  aria-label={`Subcategorías de ${category.name}`}
                >
                  {category.children.map((child, childIndex) => (
                    <li
                      key={child.id}
                      className="flex flex-col gap-2 rounded-ui border border-border p-3"
                    >
                      <div className="flex flex-col gap-1">
                        <p className="break-words text-base font-semibold">{child.name}</p>
                        {unitName(child.defaultBusinessUnitId) ? (
                          <p className="text-sm text-muted-foreground">
                            Unidad: {unitName(child.defaultBusinessUnitId)}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <ReorderButtons
                          name={child.name}
                          index={childIndex}
                          count={category.children.length}
                          disabled={pending}
                          onMove={(direction) =>
                            void reorder(category.children, childIndex, direction, (ids) =>
                              reorderCategoriesAction({ parentId: category.id, ids }),
                            )
                          }
                        />
                        <Button
                          variant="outline"
                          aria-label={`Editar ${child.name}`}
                          onClick={() =>
                            openCategory({
                              id: child.id,
                              name: child.name,
                              parentId: category.id,
                              defaultBusinessUnitId: child.defaultBusinessUnitId ?? "",
                            })
                          }
                        >
                          Editar
                        </Button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : null}
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );

  const unitsTab = (
    <div className="flex flex-col gap-4">
      <p className="text-base text-muted-foreground">
        Sirven para ver las ventas por rubro y para el comprobante.
      </p>
      <div>
        <Button
          onClick={() => {
            setError(undefined);
            setUnitForm({ name: "" });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Nueva unidad
        </Button>
      </div>
      {errorLine}
      <ol className="flex flex-col gap-3">
        {units.map((unit, index) => (
          <li key={unit.id}>
            <Card className="flex flex-col gap-3">
              <CardTitle className="break-words">{unit.name}</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <ReorderButtons
                  name={unit.name}
                  index={index}
                  count={units.length}
                  disabled={pending}
                  onMove={(direction) =>
                    void reorder(units, index, direction, (ids) =>
                      reorderBusinessUnitsAction({ ids }),
                    )
                  }
                />
                <Button
                  variant="outline"
                  aria-label={`Editar ${unit.name}`}
                  onClick={() => {
                    setError(undefined);
                    setUnitForm({ id: unit.id, name: unit.name });
                  }}
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  aria-label={`Archivar ${unit.name}`}
                  onClick={() => {
                    setError(undefined);
                    setArchiving({ kind: "unit", id: unit.id, name: unit.name });
                  }}
                >
                  Archivar
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );

  const formError = error ? (
    <p role="alert" className="text-base font-medium text-danger">
      {error}
    </p>
  ) : null;
  const isSubcategory = Boolean(categoryForm?.parentId);

  return (
    <>
      <Tabs
        items={[
          { value: "categories", label: "Categorías", content: categoriesTab },
          { value: "units", label: "Unidades de negocio", content: unitsTab },
        ]}
      />

      <BottomSheet
        open={categoryForm !== null}
        onOpenChange={(open) => !open && !pending && setCategoryForm(null)}
        title={
          categoryForm?.id
            ? isSubcategory
              ? "Editar subcategoría"
              : "Editar categoría"
            : isSubcategory
              ? "Nueva subcategoría"
              : "Nueva categoría"
        }
        footer={
          <>
            {categoryForm?.id ? (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  setError(undefined);
                  setArchiving({
                    kind: "category",
                    id: categoryForm.id!,
                    name: categoryForm.name,
                  });
                  setCategoryForm(null);
                }}
              >
                Archivar
              </Button>
            ) : null}
            <Button disabled={pending} onClick={() => void saveCategory()}>
              Guardar
            </Button>
          </>
        }
      >
        {categoryForm ? (
          <div className="flex flex-col gap-3">
            <TextField
              id={`${uid}-category-name`}
              label="Nombre"
              maxLength={60}
              required
              value={categoryForm.name}
              onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })}
            />
            <Select
              id={`${uid}-category-parent`}
              label="Adentro de"
              placeholder="Ninguna: es una categoría principal"
              options={parentOptions}
              value={categoryForm.parentId}
              disabled={categoryForm.hasChildren}
              hint={
                categoryForm.hasChildren
                  ? "Tiene subcategorías, así que no puede ir adentro de otra."
                  : "Las subcategorías no tienen subcategorías: hay dos niveles como máximo."
              }
              onChange={(event) =>
                setCategoryForm({ ...categoryForm, parentId: event.target.value })
              }
            />
            <Select
              id={`${uid}-category-unit`}
              label="Unidad de negocio"
              placeholder="Sin unidad por defecto"
              options={unitOptions}
              value={categoryForm.defaultBusinessUnitId}
              hint="Se propone al cargar un producto de esta categoría."
              onChange={(event) =>
                setCategoryForm({ ...categoryForm, defaultBusinessUnitId: event.target.value })
              }
            />
            {formError}
          </div>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={unitForm !== null}
        onOpenChange={(open) => !open && !pending && setUnitForm(null)}
        title={unitForm?.id ? "Editar unidad de negocio" : "Nueva unidad de negocio"}
        footer={
          <Button disabled={pending} onClick={() => void saveUnit()}>
            Guardar
          </Button>
        }
      >
        {unitForm ? (
          <div className="flex flex-col gap-3">
            <TextField
              id={`${uid}-unit-name`}
              label="Nombre"
              maxLength={60}
              required
              value={unitForm.name}
              onChange={(event) => setUnitForm({ ...unitForm, name: event.target.value })}
            />
            {formError}
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={archiving !== null}
        title={archiving ? `Archivar «${archiving.name}»` : "Archivar"}
        message="Deja de aparecer en la lista y al cargar productos. Lo que ya se vendió no cambia."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => void archive()}
        onCancel={() => {
          setArchiving(null);
          setError(undefined);
        }}
      >
        {formError}
      </ConfirmDialog>
    </>
  );
}
