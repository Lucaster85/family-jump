import { getAuth } from "@/core/auth";

// Rutas de ingreso de clientes (Better Auth). Públicas por naturaleza; el límite de pedidos se
// aplica en P10. Las que dependen de un email se apagan sin servicio de email (D14).
export async function GET(request: Request) {
  return getAuth().handler(request);
}

export async function POST(request: Request) {
  return getAuth().handler(request);
}
