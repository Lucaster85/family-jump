import { describe, expect, it } from "vitest";
import { SCRUBBED, scrubEvent, scrubText, scrubValue } from "./scrub";

describe("limpieza de datos personales del registro de errores", () => {
  it("saca emails, documentos y teléfonos de los textos", () => {
    const text = scrubText(
      "Falló el alta de ana.perez@gmail.com con DNI 30.123.456 y teléfono 11 5555 0000 (tel. 1155550000)",
    );
    expect(text).not.toMatch(/ana\.perez|30\.123\.456|1155550000|5555/);
    expect(text).toContain("Falló el alta de");
    expect(scrubText("Bearer abc.def-123_xyz")).toBe(SCRUBBED);
  });

  it("no toca números cortos ni texto común (el mensaje sigue siendo útil)", () => {
    expect(scrubText("La tarea email.send falló en el intento 3 de 5")).toBe(
      "La tarea email.send falló en el intento 3 de 5",
    );
    expect(scrubText("Error en la fila 42, columna 7")).toBe("Error en la fila 42, columna 7");
  });

  it("limpia por el nombre del campo: nombres, emails, documentos, contenidos de formularios", () => {
    const cleaned = scrubValue({
      firstName: "Ana",
      lastName: "Pérez",
      email: "ana@ejemplo.com",
      dni: "30123456",
      phone: "1155550000",
      body: { hijo: "Sofi" },
      formData: "x",
      password: "clave",
      route: "/admin/personal",
      status: 500,
      nested: [{ address: "Calle 1", total: 3 }],
    }) as Record<string, unknown>;
    for (const key of [
      "firstName",
      "lastName",
      "email",
      "dni",
      "phone",
      "body",
      "formData",
      "password",
    ])
      expect(cleaned[key], key).toBe(SCRUBBED);
    expect(cleaned.route).toBe("/admin/personal");
    expect(cleaned.status).toBe(500);
    expect(cleaned.nested).toEqual([{ address: SCRUBBED, total: 3 }]);
  });

  it("un evento sale sin usuario, sin cuerpo ni cookies del pedido, sin datos en la dirección y con el texto limpio", () => {
    const event = scrubEvent({
      user: { id: "u1", email: "ana@ejemplo.com", ip_address: "1.2.3.4" },
      request: {
        method: "POST",
        url: "https://app.ejemplo.com/admin/personal/01M8J5XRC2TTX7AE81ZPJSNKYC?email=ana@ejemplo.com&dni=30123456",
        data: { firstName: "Ana" },
        cookies: { fj_staff: "secreto" },
        headers: { authorization: "Bearer x", cookie: "fj_staff=secreto" },
      },
      message: "No se pudo enviar a ana@ejemplo.com",
      exception: {
        values: [
          {
            type: "Error",
            value: "Cliente DNI 30123456 no encontrado",
            stacktrace: { frames: [{ filename: "app.js", lineno: 10 }] },
          },
        ],
      },
      extra: { form: { nombre: "Ana", name: "Ana" }, jobType: "email.send" },
      breadcrumbs: [
        { message: "POST de ana@ejemplo.com", data: { email: "ana@ejemplo.com", status: 200 } },
      ],
      environment: "production",
    });
    const text = JSON.stringify(event);
    expect(text).not.toMatch(/ana@ejemplo|30123456|secreto|Bearer|Ana"|1\.2\.3\.4/);
    expect(event.user).toBeUndefined();
    expect(event.request).toEqual({
      method: "POST",
      url: "https://app.ejemplo.com/admin/personal/:id",
    });
    // Lo útil para arreglar el error se conserva.
    expect(event.exception?.values?.[0].type).toBe("Error");
    expect(event.exception?.values?.[0].stacktrace).toBeDefined();
    expect(event.environment).toBe("production");
    expect((event.extra as { jobType: string }).jobType).toBe("email.send");
  });

  it("no modifica el evento original", () => {
    const original = { message: "ana@ejemplo.com", user: { id: "u" } };
    scrubEvent(original);
    expect(original.message).toBe("ana@ejemplo.com");
    expect(original.user).toBeDefined();
  });
});
