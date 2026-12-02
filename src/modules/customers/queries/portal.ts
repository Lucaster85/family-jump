import { redirect } from "next/navigation";
import { findMyCustomer } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";

/**
 * Para las páginas del portal: exige la sesión del cliente y su ficha. Sin sesión, al ingreso; sin
 * ficha, a completar los datos. Todo lo que muestra una página sale de ESTA ficha (pertenencia).
 */
export async function requirePortalCustomer() {
  const session = await getCustomerSession();
  if (!session) redirect("/ingresar");
  const customer = await findMyCustomer(getDb(), session.userId);
  if (!customer) redirect("/cuenta/completar");
  return { session, customer };
}
