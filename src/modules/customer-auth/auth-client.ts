"use client";

import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Cliente de ingreso para las pantallas de clientes (mismo origen, rutas /api/auth). */
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
