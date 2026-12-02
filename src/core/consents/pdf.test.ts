import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderConsentPdf, type ConsentPdfInput } from "./pdf";

const base: ConsentPdfInput = {
  businessName: "Mi negocio",
  documentName: "Deslinde de responsabilidad para saltar",
  versionNumber: 2,
  publishedAt: "01/12/2026",
  content:
    "**Importante:** leé con atención.\n\n- Saltar tiene riesgos.\n- Hay que usar medias.\n\nAcepto las _reglas_ del lugar y el [reglamento](https://ejemplo.com/reglamento).",
  signerName: "Ana Pérez",
  signerDocument: "DNI 30123456",
  covers: ["Valentina Pérez (nació el 02/12/2019)", "Tomás Pérez (nació el 10/03/2021)"],
  signedAtText: "01/12/2026 15:30",
  channelText: "Tablet de recepción",
  ip: "127.0.0.1",
  userAgent: "Mozilla/5.0",
  hash: "d".repeat(64),
  signaturePng: null,
};

describe("PDF del consentimiento", () => {
  it("se arma con la firma y es un PDF válido", async () => {
    const signaturePng = await sharp({
      create: { width: 600, height: 200, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer();
    const bytes = await renderConsentPdf({ ...base, signaturePng });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toContain("versión 2");
  });

  it("un texto largo pasa a varias páginas", async () => {
    const content = Array.from(
      { length: 120 },
      (_, i) =>
        `Párrafo número ${i + 1} del texto legal, con varias palabras para que se corte en más de una línea.`,
    ).join("\n\n");
    const doc = await PDFDocument.load(await renderConsentPdf({ ...base, content }));
    expect(doc.getPageCount()).toBeGreaterThan(2);
  });

  it("un emoji o un carácter raro no lo rompe", async () => {
    await expect(
      renderConsentPdf({
        ...base,
        signerName: "Ana 😀 Pérez",
        content: "Hola 👋 — “comillas” ñandú ✓",
      }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });
});
