import { redirect } from "next/navigation";
import { pendingAcceptances } from "@/core/consents";
import { findMyCustomer } from "@/core/customers";
import { isModuleEnabled } from "@/core/modules";
import { getDb } from "@/core/db/client";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";

/**
 * Para las páginas del portal: exige la sesión del cliente y su ficha. Sin sesión, al ingreso; sin
 * ficha, a completar los datos. Todo lo que muestra una página sale de ESTA ficha (pertenencia).
 */
export async function requirePortalCustomer(options: { skipAcceptance?: boolean } = {}) {
  const session = await getCustomerSession();
  if (!session) redirect("/ingresar");
  const customer = await findMyCustomer(getDb(), session.userId);
  if (!customer) redirect("/cuenta/completar");
  // Si hay términos o privacidad nuevos que aceptar, se aceptan antes de seguir (una sola vez).
  if (!options.skipAcceptance && (await isModuleEnabled("consents"))) {
    const pending = await pendingAcceptances(getDb(), customer.id);
    if (pending.length > 0) redirect("/cuenta/aceptar");
  }
  return { session, customer };
}
