"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  SwitchField,
  TextField,
  useToast,
  AuditLine,
  LookupSelect,
} from "@/ui";
import {
  resetStaffPasswordAction,
  resetStaffTwoFactorAction,
  setStaffPinAction,
  unlockStaffAction,
} from "@/modules/staff-auth/actions/staff-security-actions";
import { PERMISSIONS, type PermissionKey } from "@/core/auth/permissions";
import {
  grantExtraPermissionAction,
  revokeExtraPermissionAction,
  setStaffActiveAction,
  updateStaffMemberAction,
} from "../actions/staff-actions";

export interface StaffDetailData {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  roleId: string;
  roleName: string;
  locations: { id: string; name: string }[];
  extras: { permission: string; reason: string; createdBy: string | null; createdAt: Date }[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  updatedBy: string | null;
}

/** Ficha de una persona: datos, rol, sedes, permisos extra (aparte, con motivo) y desactivar. */
export function StaffDetail({ person }: { person: StaffDetailData }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [first, setFirst] = React.useState(person.firstName);
  const [last, setLast] = React.useState(person.lastName);
  const [email, setEmail] = React.useState(person.email ?? "");
  const [phone, setPhone] = React.useState(person.phone ?? "");
  const [roleId, setRoleId] = React.useState<string | null>(person.roleId);
  const [locationId, setLocationId] = React.useState<string | null>(
    person.locations[0]?.id ?? null,
  );
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);
  const [grantOpen, setGrantOpen] = React.useState(false);
  const [permission, setPermission] = React.useState<PermissionKey>("devices.manage");
  const [reason, setReason] = React.useState("");
  const [confirmActive, setConfirmActive] = React.useState(false);
  const [pin, setPin] = React.useState("");
  const [temporary, setTemporary] = React.useState<string | null>(null);

  const run = async (task: () => Promise<{ ok: boolean; message?: string }>, done: string) => {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show(done, "success");
    setGrantOpen(false);
    setConfirmActive(false);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <CardTitle>Datos</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id={`${uid}-f`}
            label="Nombre"
            value={first}
            onChange={(e) => setFirst(e.target.value)}
          />
          <TextField
            id={`${uid}-l`}
            label="Apellido"
            value={last}
            onChange={(e) => setLast(e.target.value)}
          />
        </div>
        <TextField
          id={`${uid}-e`}
          label="Email (su nombre de usuario)"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          id={`${uid}-p`}
          label="Teléfono"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <LookupSelect
          id={`${uid}-r`}
          label="Rol"
          required
          lookupKey="roles"
          value={roleId}
          initialLabel={person.roleName}
          onChange={(id) => setRoleId(id)}
        />
        <LookupSelect
          id={`${uid}-s`}
          label="Sede"
          lookupKey="locations"
          value={locationId}
          initialLabel={person.locations[0]?.name}
          onChange={(id) => setLocationId(id)}
        />
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
        <Button
          disabled={pending || !roleId}
          onClick={() =>
            run(
              () =>
                updateStaffMemberAction({
                  id: person.id,
                  firstName: first,
                  lastName: last,
                  email,
                  phone,
                  roleId: roleId!,
                  locationIds: locationId ? [locationId] : [],
                }),
              "Cambios guardados",
            )
          }
        >
          Guardar cambios
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Permisos extra</CardTitle>
        <CardText>Se suman a los de su rol, no vencen y quedan registrados con su motivo.</CardText>
        {person.extras.length === 0 ? (
          <CardText>No tiene permisos extra.</CardText>
        ) : (
          <ul className="flex flex-col gap-2">
            {person.extras.map((extra) => (
              <li
                key={extra.permission}
                className="flex items-center justify-between gap-2 rounded-ui bg-muted px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {PERMISSIONS[extra.permission as PermissionKey]?.name ?? extra.permission}
                  </p>
                  <p className="text-sm text-muted-foreground">Motivo: {extra.reason}</p>
                </div>
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () =>
                        revokeExtraPermissionAction({
                          staffMemberId: person.id,
                          permission: extra.permission,
                        }),
                      "Permiso quitado",
                    )
                  }
                >
                  Quitar
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button
          variant="outline"
          onClick={() => {
            setReason("");
            setError(undefined);
            setGrantOpen(true);
          }}
        >
          Dar un permiso extra
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>Acceso y PIN</CardTitle>
        <TextField
          id={`${uid}-newpin`}
          label="PIN nuevo (de 4 a 6 números)"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={pending || pin.length < 4}
            onClick={() =>
              run(async () => {
                const r = await setStaffPinAction({ staffMemberId: person.id, pin });
                if (r.ok) setPin("");
                return r;
              }, "PIN guardado")
            }
          >
            Fijar o reiniciar PIN
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(() => unlockStaffAction({ staffMemberId: person.id }), "Persona desbloqueada")
            }
          >
            Desbloquear
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const r = await resetStaffPasswordAction({ staffMemberId: person.id });
                if (r.ok) setTemporary(r.data.temporaryPassword);
                return r;
              }, "Contraseña temporal generada")
            }
          >
            Nueva contraseña temporal
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(
                () => resetStaffTwoFactorAction({ staffMemberId: person.id }),
                "Segundo factor reiniciado",
              )
            }
          >
            Reiniciar segundo factor
          </Button>
        </div>
        {temporary ? (
          <div className="rounded-ui bg-muted px-3 py-3 text-center">
            <p className="text-sm text-muted-foreground">
              Contraseña temporal (se muestra una sola vez; tiene que cambiarla al ingresar):
            </p>
            <p data-testid="temporary-password" className="font-mono text-2xl">
              {temporary}
            </p>
            <Button variant="ghost" onClick={() => setTemporary(null)}>
              Ya la anoté
            </Button>
          </div>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-3">
        <SwitchField
          id={`${uid}-a`}
          label="La persona está activa"
          hint="Si la desactivás, no puede operar."
          checked={person.isActive}
          onCheckedChange={() => setConfirmActive(true)}
        />
        <Link href="/admin/personal" className="text-sm font-medium text-brand">
          Volver a Personal
        </Link>
      </Card>

      <AuditLine
        createdAt={person.createdAt}
        updatedAt={person.updatedAt}
        createdBy={person.createdBy}
        updatedBy={person.updatedBy}
      />

      <BottomSheet
        open={grantOpen}
        onOpenChange={setGrantOpen}
        title="Dar un permiso extra"
        footer={
          <Button
            disabled={pending || reason.trim().length < 3}
            onClick={() =>
              run(
                () => grantExtraPermissionAction({ staffMemberId: person.id, permission, reason }),
                "Permiso dado",
              )
            }
          >
            Dar permiso
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor={`${uid}-perm`}>
            Permiso
            <select
              id={`${uid}-perm`}
              className="min-h-11 rounded-ui border border-border bg-background px-3 text-base"
              value={permission}
              onChange={(e) => setPermission(e.target.value as PermissionKey)}
            >
              {(Object.keys(PERMISSIONS) as PermissionKey[]).map((key) => (
                <option key={key} value={key}>
                  {PERMISSIONS[key].name}
                </option>
              ))}
            </select>
          </label>
          <TextField
            id={`${uid}-reason`}
            label="Motivo (obligatorio)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={error}
          />
        </div>
      </BottomSheet>
      <ConfirmDialog
        open={confirmActive}
        pending={pending}
        destructive={person.isActive}
        title={person.isActive ? "¿Desactivar a la persona?" : "¿Activar a la persona?"}
        message={
          person.isActive
            ? "No va a poder operar hasta que la actives de nuevo."
            : "Va a poder operar según su rol."
        }
        confirmLabel={person.isActive ? "Desactivar" : "Activar"}
        onCancel={() => setConfirmActive(false)}
        onConfirm={() =>
          run(
            () => setStaffActiveAction({ id: person.id, active: !person.isActive }),
            person.isActive ? "Persona desactivada" : "Persona activada",
          )
        }
      />
    </div>
  );
}
