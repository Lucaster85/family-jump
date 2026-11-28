import { headers } from "next/headers";
import { getAuth } from "@/core/auth";

export interface CustomerSession {
  userId: string;
  name: string;
  email: string;
}

/**
 * Sesión del cliente actual, o `null`. Solo vale con el email verificado y la cuenta activa.
 * Una cuenta de cliente NUNCA da acceso al sistema interno: esto no tiene nada que ver con `/admin`.
 */
export async function getCustomerSession(): Promise<CustomerSession | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = session.user as typeof session.user & { status?: string };
  if (!user.emailVerified || user.status === "disabled") return null;
  return { userId: user.id, name: user.name, email: user.email };
}
