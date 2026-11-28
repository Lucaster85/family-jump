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
  EmptyState,
  LookupSelect,
  SearchBar,
  StatusBadge,
  TextField,
  useToast,
} from "@/ui";
import { createStaffMemberAction } from "../actions/staff-actions";

export interface StaffRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  isActive: boolean;
  roleName: string;
}

/** Personas en tarjetas (nombre, rol, estado) y el alta de una persona nueva. */
export function StaffManager({ staff }: { staff: StaffRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [roleId, setRoleId] = React.useState<string | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);
  const [created, setCreated] = React.useState<{ id: string; password: string } | null>(null);

  const visible = staff.filter((p) =>
    `${p.firstName} ${p.lastName}`.toLowerCase().includes(search.toLowerCase()),
  );

  async function save() {
    if (pending || !roleId) return;
    setPending(true);
    const result = await createStaffMemberAction({
      firstName,
      lastName,
      email,
      roleId,
      locationIds: locationId ? [locationId] : [],
    });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Persona agregada", "success");
    setOpen(false);
    // La contraseña temporal se muestra UNA sola vez, para dársela en mano.
    if (result.data.temporaryPassword)
      setCreated({ id: result.data.id, password: result.data.temporaryPassword });
    else router.push(`/admin/personal/${result.data.id}`);
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <SearchBar
            className="flex-1"
            value={search}
            onChange={setSearch}
            placeholder="Buscar persona"
          />
          <Button
            onClick={() => {
              setFirstName("");
              setLastName("");
              setEmail("");
              setRoleId(null);
              setLocationId(null);
              setError(undefined);
              setOpen(true);
            }}
          >
            Agregar persona
          </Button>
        </div>
        {visible.length === 0 ? (
          <EmptyState
            title="No hay personas"
            description="Agregá a la primera persona del equipo."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {visible.map((person) => (
              <li key={person.id}>
                <Link href={`/admin/personal/${person.id}`}>
                  <Card className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle>
                        {person.firstName} {person.lastName}
                      </CardTitle>
                      <CardText>{person.roleName}</CardText>
                    </div>
                    <StatusBadge tone={person.isActive ? "success" : "neutral"}>
                      {person.isActive ? "Activa" : "Inactiva"}
                    </StatusBadge>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <BottomSheet
        open={created !== null}
        onOpenChange={(value) => {
          if (!value && created) {
            const id = created.id;
            setCreated(null);
            router.push(`/admin/personal/${id}`);
          }
        }}
        title="Contraseña temporal"
        description="Dásela en mano. Se muestra una sola vez y tiene que cambiarla en su primer ingreso. No se manda ningún email."
        footer={
          <Button
            onClick={() => {
              if (created) {
                const id = created.id;
                setCreated(null);
                router.push(`/admin/personal/${id}`);
              }
            }}
          >
            Ya la anoté
          </Button>
        }
      >
        <p
          data-testid="temporary-password"
          className="rounded-ui bg-muted px-3 py-4 text-center font-mono text-2xl"
        >
          {created?.password}
        </p>
      </BottomSheet>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title="Agregar persona"
        footer={
          <Button
            onClick={save}
            disabled={pending || !firstName.trim() || !lastName.trim() || !roleId}
          >
            Agregar
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField
            id={`${uid}-first`}
            label="Nombre"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <TextField
            id={`${uid}-last`}
            label="Apellido"
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
          <LookupSelect
            id={`${uid}-role`}
            label="Rol"
            required
            lookupKey="roles"
            value={roleId}
            onChange={(id) => setRoleId(id)}
          />
          <LookupSelect
            id={`${uid}-loc`}
            label="Sede"
            lookupKey="locations"
            value={locationId}
            onChange={(id) => setLocationId(id)}
          />
          <TextField
            id={`${uid}-email`}
            label="Email (su nombre de usuario)"
            type="email"
            hint="Solo si va a ingresar con usuario y contraseña. Quien opera solo con PIN no lo necesita."
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
        </div>
      </BottomSheet>
    </>
  );
}
