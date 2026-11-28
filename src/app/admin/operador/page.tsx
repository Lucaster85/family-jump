import { redirect } from "next/navigation";
import { listOperators } from "@/core/staff-auth";
import { OperatorPicker } from "@/modules/staff-auth/components/operator-picker";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { getCurrentDevice, getCurrentStaff } from "@/modules/staff-auth/server";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = { title: "Operador" };

/**
 * Pantalla del puesto: sin operador activo, solo se ve cómo elegir quién opera. Fuera de un dispositivo
 * enrolado el PIN no sirve para nada.
 */
export default async function OperatorPage() {
  const current = await getCurrentStaff();
  if (current?.session.method === "pin") redirect("/admin");
  const device = await getCurrentDevice();
  if (!device) {
    return (
      <EmptyState
        title="Este dispositivo no es un puesto del local"
        description="Un encargado tiene que enrolarlo desde Dispositivos, con su usuario y contraseña."
      />
    );
  }
  const operators = await listOperators(getActionRuntime().getDb(), device);
  return (
    <>
      <PageHeader
        title="¿Quién opera?"
        description={`Puesto: ${device.name}`}
        helpTopic="operar-con-pin-y-cambiar-de-operador"
      />
      <OperatorPicker operators={operators} />
    </>
  );
}
