"use client";

import * as React from "react";
import {
  AdminFrame,
  AuditLine,
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  CheckboxField,
  ConfirmDialog,
  DateField,
  Dialog,
  BottomSheet,
  EmptyState,
  ErrorState,
  FilterSelect,
  ListFilters,
  LoadingState,
  LookupSelect,
  MoneyField,
  PageHeader,
  PinPad,
  SearchBar,
  Select,
  StatusBadge,
  SwitchField,
  Tabs,
  TextField,
  icons,
  useToast,
  type NavItem,
} from "@/ui";

const NAV: NavItem[] = [
  { href: "/admin/_ui", label: "Inicio", icon: icons.Home },
  { href: "/admin/reservas", label: "Reservas", icon: icons.CalendarDays },
  { href: "/admin/clientes", label: "Clientes", icon: icons.Users },
  { href: "/admin/config", label: "Ajustes", icon: icons.Settings },
];

const SAMPLE = [
  { id: "1", name: "Cumpleaños de Sofi", status: "Confirmada" },
  { id: "2", name: "Grupo escolar 4°B", status: "Pendiente" },
  { id: "3", name: "Familia Gómez", status: "Confirmada" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 pb-6">
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Showcase() {
  const toast = useToast();
  const [text, setText] = React.useState("");
  const [money, setMoney] = React.useState("");
  const [date, setDate] = React.useState("");
  const [checked, setChecked] = React.useState(false);
  const [enabled, setEnabled] = React.useState(true);
  const [select, setSelect] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [lookup, setLookup] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState(false);
  const [sheet, setSheet] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);

  const visible = SAMPLE.filter(
    (item) =>
      item.name.toLowerCase().includes(search.toLowerCase()) &&
      (status === "" || item.status === status),
  );

  return (
    <>
      <PageHeader
        title="Componentes"
        description="Página de muestra del design system. Solo existe en desarrollo."
        helpTopic="componentes"
        action={<Button onClick={() => toast.show("Guardado", "success")}>Acción principal</Button>}
      />

      <Section title="Campos">
        <TextField
          id="demo-text"
          label="Nombre"
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint="Como figura en el DNI"
        />
        <TextField
          id="demo-error"
          label="Con error"
          defaultValue="abc"
          error="Este campo es obligatorio"
        />
        <MoneyField
          id="demo-money"
          label="Monto"
          value={money}
          onChange={setMoney}
          hint="Podés usar coma o punto"
        />
        <DateField
          id="demo-date"
          label="Fecha"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Select
          id="demo-select"
          label="Sede"
          value={select}
          onChange={(e) => setSelect(e.target.value)}
          placeholder="Elegí una sede"
          options={[
            { value: "a", label: "Belgrano" },
            { value: "b", label: "Palermo" },
          ]}
        />
        <LookupSelect
          id="demo-lookup"
          label="Rol"
          lookupKey="roles"
          value={lookup}
          onChange={(id) => setLookup(id)}
        />
        <CheckboxField
          id="demo-check"
          label="Acepto los términos"
          checked={checked}
          onCheckedChange={setChecked}
        />
        <SwitchField
          id="demo-switch"
          label="Módulo prendido"
          hint="Se puede apagar cuando quieras"
          checked={enabled}
          onCheckedChange={setEnabled}
        />
      </Section>

      <Section title="Lista">
        <div className="flex gap-2">
          <SearchBar className="flex-1" value={search} onChange={setSearch} />
          <ListFilters activeCount={status ? 1 : 0} onClear={() => setStatus("")}>
            <FilterSelect
              id="demo-status"
              label="Estado"
              value={status}
              onChange={setStatus}
              options={[
                { value: "Confirmada", label: "Confirmada" },
                { value: "Pendiente", label: "Pendiente" },
              ]}
            />
          </ListFilters>
        </div>
        <CardList
          items={visible}
          getKey={(item) => item.id}
          empty={{
            title: "No hay reservas",
            description: "Probá con otra búsqueda o limpiá los filtros.",
          }}
          page={1}
          pageCount={3}
          onPageChange={() => {}}
          renderItem={(item) => (
            <Card className="flex items-center justify-between gap-3">
              <div>
                <CardTitle>{item.name}</CardTitle>
                <CardText>Sábado 15:00</CardText>
              </div>
              <StatusBadge tone={item.status === "Confirmada" ? "success" : "warning"}>
                {item.status}
              </StatusBadge>
            </Card>
          )}
        />
      </Section>

      <Section title="Estados">
        <Card>
          <LoadingState />
        </Card>
        <Card>
          <EmptyState
            title="Todavía no hay nada"
            description="Cuando haya datos, los vas a ver acá."
          />
        </Card>
        <Card>
          <ErrorState onRetry={() => toast.show("Reintentando…")} />
        </Card>
        <div className="flex flex-wrap gap-2">
          <StatusBadge>Neutral</StatusBadge>
          <StatusBadge tone="success">Éxito</StatusBadge>
          <StatusBadge tone="warning">Atención</StatusBadge>
          <StatusBadge tone="danger">Error</StatusBadge>
          <StatusBadge tone="info">Info</StatusBadge>
        </div>
      </Section>

      <Section title="Diálogos y avisos">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDialog(true)}>
            Diálogo
          </Button>
          <Button variant="outline" onClick={() => setSheet(true)}>
            Panel inferior
          </Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Confirmación
          </Button>
          <Button variant="secondary" onClick={() => toast.show("Aviso de ejemplo")}>
            Aviso
          </Button>
        </div>
        <Dialog
          open={dialog}
          onOpenChange={setDialog}
          title="Diálogo"
          description="Un diálogo centrado."
          footer={<Button onClick={() => setDialog(false)}>Listo</Button>}
        />
        <BottomSheet
          open={sheet}
          onOpenChange={setSheet}
          title="Panel inferior"
          description="En celular sube desde abajo."
          footer={<Button onClick={() => setSheet(false)}>Listo</Button>}
        />
        <ConfirmDialog
          open={confirm}
          destructive
          title="¿Anular la reserva?"
          message="Esta acción no se puede deshacer."
          confirmLabel="Anular"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            toast.show("Reserva anulada", "error");
          }}
        />
      </Section>

      <Section title="Botones">
        <div className="flex flex-wrap gap-2">
          <Button>Principal</Button>
          <Button variant="secondary">Secundario</Button>
          <Button variant="outline">Contorno</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="danger">Peligro</Button>
          <Button disabled>Deshabilitado</Button>
        </div>
      </Section>

      <Section title="Teclado de PIN">
        <PinPad onSubmit={() => toast.show("PIN ingresado", "success")} />
      </Section>

      <Section title="Pestañas y ficha">
        <Tabs
          items={[
            { value: "datos", label: "Datos", content: <CardText>Contenido de datos.</CardText> },
            {
              value: "historial",
              label: "Historial",
              content: <CardText>Contenido del historial.</CardText>,
            },
          ]}
        />
        <AuditLine
          createdAt={new Date("2026-03-16T01:00:00Z")}
          updatedAt={new Date("2026-03-17T15:30:00Z")}
          createdBy="Ana Pérez"
          updatedBy="Luis Gómez"
        />
      </Section>
    </>
  );
}

export function UiShowcase() {
  return (
    <AdminFrame items={NAV} brandName="Family Jump">
      <Showcase />
    </AdminFrame>
  );
}
