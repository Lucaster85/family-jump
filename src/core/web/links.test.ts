import { describe, expect, it } from "vitest";
import { directionsLink, isSafeLink, safeLink, socialLink, whatsappLink } from "./links";

describe("safeLink", () => {
  it("acepta direcciones internas, https, mailto y tel", () => {
    expect(safeLink("/reservar")).toBe("/reservar");
    expect(safeLink(" /cumples?x=1 ")).toBe("/cumples?x=1");
    expect(safeLink("https://ejemplo.com/a")).toBe("https://ejemplo.com/a");
    expect(safeLink("mailto:hola@ejemplo.com")).toBe("mailto:hola@ejemplo.com");
    expect(safeLink("tel:+5491155550000")).toBe("tel:+5491155550000");
  });

  it("rechaza lo peligroso o mal formado", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>",
      "vbscript:x",
      "//otro.sitio/x",
      "/\\otro.sitio",
      "http://ejemplo.com",
      "ftp://ejemplo.com",
      "reservar",
      "https://",
      "https://usuario:clave@ejemplo.com",
      "https://ejemplo.com@otro-sitio.com",
      "/con espacio",
    ]) {
      expect(safeLink(bad), bad).toBeNull();
    }
  });

  it("vacío es válido para un campo opcional, pero no es un enlace", () => {
    expect(safeLink("")).toBeNull();
    expect(isSafeLink("")).toBe(true);
    expect(isSafeLink("javascript:alert(1)")).toBe(false);
    expect(isSafeLink("/reservar")).toBe(true);
  });
});

describe("whatsappLink", () => {
  it("deja solo los dígitos", () => {
    expect(whatsappLink("+54 9 11 5555-0000")).toBe("https://wa.me/5491155550000");
  });
  it("rechaza números imposibles", () => {
    expect(whatsappLink("123")).toBeNull();
    expect(whatsappLink("")).toBeNull();
    expect(whatsappLink("1".repeat(16))).toBeNull();
  });
});

describe("directionsLink y socialLink", () => {
  it("codifica la dirección", () => {
    expect(directionsLink("Av. Cabildo 1234, CABA")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Av.%20Cabildo%201234%2C%20CABA",
    );
    expect(directionsLink("  ")).toBeNull();
  });
  it("arma el enlace de la red desde el usuario o desde la dirección", () => {
    expect(socialLink("instagram", "@familyjump")).toBe("https://www.instagram.com/familyjump");
    expect(socialLink("tiktok", "familyjump")).toBe("https://www.tiktok.com/@familyjump");
    expect(socialLink("facebook", "https://www.facebook.com/familyjump")).toBe(
      "https://www.facebook.com/familyjump",
    );
    expect(socialLink("instagram", "javascript:alert(1)")).toBeNull();
    expect(socialLink("instagram", "con espacios raros")).toBeNull();
    expect(socialLink("instagram", "")).toBeNull();
  });
});
