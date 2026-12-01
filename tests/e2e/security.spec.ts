import { expect, test } from "@playwright/test";

test("las páginas responden con las cabeceras de seguridad y la política de contenido con nonce", async ({
  request,
}) => {
  const response = await request.get("/ingresar");
  const headers = response.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  const csp = headers["content-security-policy"];
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(csp).toContain("frame-ancestors 'none'");
});

test("cada pedido trae un nonce distinto y los scripts de la página lo usan", async ({
  request,
}) => {
  const nonceOf = (csp: string) => /'nonce-([^']+)'/.exec(csp)![1];
  const first = await request.get("/ingresar");
  const second = await request.get("/ingresar");
  const nonce = nonceOf(first.headers()["content-security-policy"]);
  expect(nonce).not.toBe(nonceOf(second.headers()["content-security-policy"]));
  const html = await first.text();
  expect(html).toContain(`nonce="${nonce}"`);
});

test("la política de contenido no bloquea nada en las pantallas principales", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy|refused to (load|execute|apply)/i.test(message.text()))
      violations.push(message.text());
  });
  for (const path of ["/", "/ingresar", "/crear-cuenta", "/admin/_ui"]) {
    await page.goto(path);
    await page.waitForLoadState("load");
    await page.waitForTimeout(1000); // tiempo para que se hidrate y aparezcan los avisos del navegador
  }
  expect(violations).toEqual([]);
  // La marca se aplica con un estilo en línea que lleva el nonce: si se bloqueara, no habría color de marca.
  const brand = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim(),
  );
  expect(brand).toMatch(/^#[0-9a-fA-F]{6}$/);
});

test("el alta de cuentas tiene límite de pedidos por dirección IP (5 por hora)", async ({
  request,
  baseURL,
}) => {
  const headers = {
    "x-forwarded-for": `172.16.${Date.now() % 250}.${Math.floor(Math.random() * 250)}`,
    origin: new URL(baseURL!).origin,
  };
  const signUp = (n: number) =>
    request.post("/api/auth/sign-up/email", {
      headers,
      data: {
        name: "Ana",
        email: `limite-${Date.now()}-${n}@ejemplo.com`,
        password: "una-clave-larga-123",
      },
    });
  for (let n = 0; n < 5; n++) expect((await signUp(n)).status()).toBe(200);
  const sixth = await signUp(5);
  expect(sixth.status()).toBe(429);
  expect(await sixth.text()).toContain("Demasiados intentos");
});
