import { cookies } from "next/headers";
import { getEnv } from "@/core/env";
import { SIGNING_PASS_MINUTES } from "@/core/consents";

/** Cookie del pase de firma de la tablet: el navegador no la puede leer y vence con el pase. */
export const SIGNING_COOKIE = "fj_signing";

export async function readSigningCookie(): Promise<string | undefined> {
  return (await cookies()).get(SIGNING_COOKIE)?.value;
}

export async function setSigningCookie(token: string): Promise<void> {
  (await cookies()).set(SIGNING_COOKIE, token, {
    httpOnly: true,
    secure: getEnv().APP_ENV !== "local",
    sameSite: "strict",
    path: "/",
    maxAge: SIGNING_PASS_MINUTES * 60,
  });
}

export async function clearSigningCookie(): Promise<void> {
  (await cookies()).set(SIGNING_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
