import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  generateTemporaryPassword,
  hashToken,
  randomToken,
  signPayload,
  verifySigned,
} from "./crypto";
import { hashPin, validatePin, verifyPin } from "./pin";
import {
  base32Decode,
  base32Encode,
  generateBackupCodes,
  generateTotpSecret,
  otpauthUri,
  totpCode,
  totpStep,
  verifyTotp,
} from "./totp";

const SECRET = "una-clave-de-instancia-de-al-menos-32-caracteres";

describe("credenciales y firmas", () => {
  it("las credenciales son distintas, largas y el hash depende de la clave de la instancia", () => {
    expect(randomToken()).not.toBe(randomToken());
    expect(randomToken().length).toBeGreaterThanOrEqual(43);
    const token = randomToken();
    expect(hashToken(token, SECRET)).toHaveLength(64);
    expect(hashToken(token, SECRET)).not.toBe(hashToken(token, SECRET + "x"));
    expect(hashToken(token, SECRET)).not.toContain(token);
  });

  it("un dato firmado no se puede falsificar", () => {
    const signed = signPayload({ userId: "u1", stage: "password" }, SECRET);
    expect(verifySigned(signed, SECRET)).toEqual({ userId: "u1", stage: "password" });
    expect(
      verifySigned(signed, "otra-clave-de-instancia-de-32-caracteres!!"),
      "otra instancia",
    ).toBeNull();
    const [body, signature] = signed.split(".");
    const forged = Buffer.from(JSON.stringify({ userId: "u2", stage: "password" })).toString(
      "base64url",
    );
    expect(verifySigned(`${forged}.${signature}`, SECRET)).toBeNull();
    expect(verifySigned(`${body}.firma`, SECRET)).toBeNull();
    expect(verifySigned("basura", SECRET)).toBeNull();
  });

  it("el secreto del segundo factor se cifra y solo se abre con la clave de la instancia", () => {
    const encrypted = encryptSecret("JBSWY3DPEHPK3PXP", SECRET);
    expect(encrypted).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptSecret(encrypted, SECRET)).toBe("JBSWY3DPEHPK3PXP");
    expect(() => decryptSecret(encrypted, "otra-clave-de-instancia-de-32-caracteres!!")).toThrow();
    expect(encryptSecret("x", SECRET)).not.toBe(encryptSecret("x", SECRET));
  });

  it("la contraseña temporal es legible, sin letras ambiguas, y distinta cada vez", () => {
    const password = generateTemporaryPassword();
    expect(password).toHaveLength(12);
    expect(password).not.toMatch(/[0O1lI]/);
    expect(generateTemporaryPassword()).not.toBe(password);
  });
});

describe("PIN", () => {
  it("valida largo, solo dígitos y que no sea obvio", () => {
    expect(validatePin("4829")).toBeNull();
    expect(validatePin("482915")).toBeNull();
    expect(validatePin("123")).toMatch(/entre 4 y 6/);
    expect(validatePin("1234567")).toMatch(/entre 4 y 6/);
    expect(validatePin("12a4")).toMatch(/números/);
    expect(validatePin("1111")).toMatch(/iguales/);
    expect(validatePin("1234")).toMatch(/secuencia/);
    expect(validatePin("9876")).toMatch(/secuencia/);
    expect(validatePin("2468")).toBeNull();
    expect(validatePin("12345678", { minLength: 6, maxLength: 8 })).toMatch(/secuencia/);
  });

  it("se guarda con hash y se verifica sin comparar en claro", async () => {
    const hash = await hashPin("4829");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("4829");
    expect(await verifyPin("4829", hash)).toBe(true);
    expect(await verifyPin("4830", hash)).toBe(false);
    expect(await verifyPin("4829", null)).toBe(false);
    expect(await verifyPin("4829", "no-es-un-hash")).toBe(false);
    expect(await hashPin("4829")).not.toBe(hash); // sal distinta
  });
});

describe("segundo factor (TOTP)", () => {
  // Vectores de RFC 6238 (SHA1, secreto "12345678901234567890"), 6 dígitos.
  const rfcSecret = base32Encode(Buffer.from("12345678901234567890"));

  it("coincide con los vectores del RFC 6238", () => {
    expect(totpCode(rfcSecret, totpStep(new Date(59_000)))).toBe("287082");
    expect(totpCode(rfcSecret, totpStep(new Date(1_111_111_109_000)))).toBe("081804");
    expect(totpCode(rfcSecret, totpStep(new Date(2_000_000_000_000)))).toBe("279037");
  });

  it("base32 va y vuelve", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(secret))).toBe(secret);
    expect(() => base32Decode("1!")).toThrow();
  });

  it("acepta el código del paso actual y de los vecinos (desfase del reloj), no los lejanos ni los mal formados", () => {
    const secret = generateTotpSecret();
    const now = new Date("2026-03-16T12:00:10Z");
    const step = totpStep(now);
    expect(verifyTotp(secret, totpCode(secret, step), now)).toBe(step);
    expect(verifyTotp(secret, totpCode(secret, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(secret, totpCode(secret, step + 1), now)).toBe(step + 1);
    expect(verifyTotp(secret, totpCode(secret, step + 3), now)).toBeNull();
    expect(verifyTotp(secret, totpCode(secret, step - 3), now)).toBeNull();
    expect(verifyTotp(secret, "12345", now)).toBeNull();
    expect(verifyTotp(secret, "abcdef", now)).toBeNull();
  });

  it("arma la dirección para la aplicación de códigos y genera códigos de respaldo", () => {
    const uri = otpauthUri("JBSWY3DPEHPK3PXP", "ana@ejemplo.com", "Salto Alto");
    expect(uri).toContain("otpauth://totp/Salto%20Alto:ana%40ejemplo.com?secret=JBSWY3DPEHPK3PXP");
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    expect(codes[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});
