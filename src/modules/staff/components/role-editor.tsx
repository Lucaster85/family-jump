"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, SwitchField, TextField, useToast } from "@/ui";
import { PERMISSIONS, type PermissionKey } from "@/core/auth/permissions";
import { updateRoleAction } from "../actions/staff-actions";

/** Ficha de un rol: sus permisos agrupados, con un interruptor por permiso y el campo del tope donde corresponde. */
export function RoleEditor({
  role,
  permissions,
  editable,
}: {
  role: {
    id: string;
    key: string;
    name: string;
    description: string | null;
    level: number;
    isSystem: boolean;
  };
  permissions: { permission: string; value: string | null }[];
  editable: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [name, setName] = React.useState(role.name);
  const [level, setLevel] = React.useState(String(role.level));
  const [enabled, setEnabled] = React.useState(
    () => new Map(permissions.map((p) => [p.permission, p.value === null ? "" : p.value])),
  );
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  const groups = new Map<string, PermissionKey[]>();
  for (const key of Object.keys(PERMISSIONS) as PermissionKey[]) {
    groups.set(PERMISSIONS[key].group, [...(groups.get(PERMISSIONS[key].group) ?? []), key]);
  }

  async function save() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await updateRoleAction({
      id: role.id,
      name,
      description: role.description ?? "",
      level: Number(level),
      permissions: [...enabled.entries()].map(([permission, value]) => ({
        permission,
        value: value === "" ? null : Number(value),
      })),
    });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Rol guardado", "success");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <TextField
          id={`${uid}-n`}
          label="Nombre"
          value={name}
          disabled={!editable}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          id={`${uid}-lv`}
          label="Nivel"
          inputMode="numeric"
          value={level}
          disabled={!editable || role.isSystem}
          hint={
            role.isSystem
              ? "Un rol de sistema no cambia de nivel."
              : "Solo gestionás roles de nivel menor al tuyo."
          }
          onChange={(e) => setLevel(e.target.value)}
        />
      </Card>
      {[...groups.entries()].map(([group, keys]) => (
        <Card key={group} className="flex flex-col gap-3">
          <CardTitle>{group}</CardTitle>
          {keys.map((key) => {
            const definition = PERMISSIONS[key];
            const on = enabled.has(key);
            return (
              <div key={key} className="flex flex-col gap-2">
                <SwitchField
                  id={`${uid}-${key}`}
                  label={definition.name}
                  hint={definition.description}
                  checked={on}
                  disabled={!editable}
                  onCheckedChange={(checked) =>
                    setEnabled((m) => {
                      const next = new Map(m);
                      if (checked) next.set(key, "");
                      else next.delete(key);
                      return next;
                    })
                  }
                />
                {on && definition.hasValue ? (
                  <TextField
                    id={`${uid}-${key}-v`}
                    label="Tope"
                    inputMode="decimal"
                    value={enabled.get(key) ?? ""}
                    disabled={!editable}
                    onChange={(e) => setEnabled((m) => new Map(m).set(key, e.target.value))}
                  />
                ) : null}
              </div>
            );
          })}
        </Card>
      ))}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      {editable ? (
        <Button disabled={pending} onClick={save}>
          Guardar rol
        </Button>
      ) : (
        <CardText>No podés editar este rol: es de tu mismo nivel o de uno superior.</CardText>
      )}
    </div>
  );
}
