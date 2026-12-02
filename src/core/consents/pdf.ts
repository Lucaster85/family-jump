import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * PDF del texto firmado (K10): A4, fuentes estándar, con el texto completo, quién firmó, a quiénes
 * cubre, cuándo, por dónde, la huella y la imagen de la firma. Lo genera el worker.
 *
 * Las fuentes estándar no tienen todos los caracteres (por ejemplo, emojis): los que no pueden
 * escribirse se reemplazan por "?" en vez de romper el PDF.
 */

export interface ConsentPdfInput {
  businessName: string;
  documentName: string;
  versionNumber: number;
  publishedAt: string;
  /** Markdown acotado del texto legal. */
  content: string;
  signerName: string;
  signerDocument: string;
  /** "Valentina Pérez (nació el 02/12/2019)", o "3 saltadores sin identificar". */
  covers: string[];
  signedAtText: string;
  channelText: string;
  ip: string;
  userAgent: string;
  hash: string;
  /** PNG de la firma; `null` en una aceptación sin firma. */
  signaturePng: Buffer | null;
}

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 50;
const WIDTH = PAGE.width - MARGIN * 2;

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

interface Run {
  text: string;
  font: keyof Fonts;
}

/** Deja solo los caracteres que la fuente puede escribir. */
function safeText(font: PDFFont, text: string, cache: Map<string, string>): string {
  let out = "";
  for (const char of text.replace(/\r/g, "").replace(/\t/g, " ")) {
    let mapped = cache.get(char);
    if (mapped === undefined) {
      try {
        font.encodeText(char);
        mapped = char;
      } catch {
        mapped = "?";
      }
      cache.set(char, mapped);
    }
    out += mapped;
  }
  return out;
}

/** Negrita (`**x**`) y cursiva (`*x*` o `_x_`) de una línea; los links quedan como "texto (dirección)". */
function inlineRuns(line: string): Run[] {
  const text = line.replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1 ($2)");
  const runs: Run[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) runs.push({ text: text.slice(last, match.index), font: "regular" });
    const token = match[0];
    if (token.startsWith("**")) runs.push({ text: token.slice(2, -2), font: "bold" });
    else runs.push({ text: token.slice(1, -1), font: "italic" });
    last = match.index! + token.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), font: "regular" });
  return runs;
}

class Writer {
  page!: PDFPage;
  y = 0;
  readonly pages: PDFPage[] = [];
  private cache = new Map<string, string>();

  constructor(
    private doc: PDFDocument,
    private fonts: Fonts,
  ) {
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
    this.pages.push(this.page);
    this.y = PAGE.height - MARGIN;
  }

  ensure(space: number) {
    if (this.y - space < MARGIN + 20) this.newPage();
  }

  /** Escribe un párrafo con cortes de línea automáticos. */
  paragraph(runs: Run[], size = 10, indent = 0, gap = 6) {
    const lineHeight = size * 1.4;
    const words: { text: string; font: keyof Fonts }[] = [];
    for (const run of runs)
      for (const piece of run.text.split(/(\s+)/))
        if (piece)
          words.push({ text: safeText(this.fonts[run.font], piece, this.cache), font: run.font });
    let line: typeof words = [];
    let width = 0;
    const flush = () => {
      this.ensure(lineHeight);
      let x = MARGIN + indent;
      for (const word of line) {
        this.page.drawText(word.text, { x, y: this.y - size, size, font: this.fonts[word.font] });
        x += this.fonts[word.font].widthOfTextAtSize(word.text, size);
      }
      this.y -= lineHeight;
      line = [];
      width = 0;
    };
    for (const word of words) {
      const w = this.fonts[word.font].widthOfTextAtSize(word.text, size);
      if (width + w > WIDTH - indent && line.length > 0 && word.text.trim()) flush();
      if (line.length === 0 && !word.text.trim()) continue;
      line.push(word);
      width += w;
    }
    if (line.length > 0) flush();
    this.y -= gap;
  }

  text(text: string, font: keyof Fonts = "regular", size = 10, gap = 6) {
    this.paragraph([{ text, font }], size, 0, gap);
  }
}

/** Escribe el Markdown acotado: párrafos, listas (con viñeta o numeradas), negrita y cursiva. */
function writeMarkdown(writer: Writer, markdown: string) {
  const blocks = markdown.replace(/\r/g, "").split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split("\n").filter((line) => line.trim());
    if (lines.length === 0) continue;
    const isList = lines.every((line) => /^\s*([-*+]|\d+\.)\s+/.test(line));
    if (isList) {
      lines.forEach((line, index) => {
        const numbered = /^\s*\d+\./.test(line);
        const bullet = numbered ? `${index + 1}. ` : "• ";
        const body = line.replace(/^\s*([-*+]|\d+\.)\s+/, "");
        writer.paragraph([{ text: bullet, font: "regular" }, ...inlineRuns(body)], 10, 10, 2);
      });
      writer.y -= 4;
    } else {
      writer.paragraph(inlineRuns(lines.join(" ")));
    }
  }
}

export async function renderConsentPdf(input: ConsentPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${input.documentName} — versión ${input.versionNumber}`);
  doc.setProducer(input.businessName);
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  const writer = new Writer(doc, fonts);

  writer.text(input.businessName, "bold", 12, 4);
  writer.text(input.documentName, "bold", 16, 4);
  writer.text(
    `Versión ${input.versionNumber}, publicada el ${input.publishedAt}`,
    "regular",
    9,
    14,
  );
  writeMarkdown(writer, input.content);

  writer.y -= 10;
  writer.ensure(120);
  writer.text("Datos de la firma", "bold", 12, 6);
  const row = (label: string, value: string) =>
    writer.paragraph(
      [
        { text: `${label}: `, font: "bold" },
        { text: value, font: "regular" },
      ],
      10,
      0,
      3,
    );
  row("Firmante", `${input.signerName}${input.signerDocument ? ` — ${input.signerDocument}` : ""}`);
  row("Cubre a", input.covers.length ? input.covers.join("; ") : "—");
  row("Fecha y hora", input.signedAtText);
  row("Canal", input.channelText);
  row("IP", input.ip || "—");
  row("Navegador", (input.userAgent || "—").slice(0, 160));
  row("Huella (SHA-256)", input.hash);

  if (input.signaturePng) {
    const image = await doc.embedPng(input.signaturePng);
    const scale = Math.min(220 / image.width, 90 / image.height, 1);
    const w = image.width * scale;
    const h = image.height * scale;
    writer.ensure(h + 30);
    writer.y -= 8;
    writer.page.drawImage(image, { x: MARGIN, y: writer.y - h, width: w, height: h });
    writer.y -= h + 4;
    writer.page.drawLine({
      start: { x: MARGIN, y: writer.y },
      end: { x: MARGIN + 220, y: writer.y },
      thickness: 0.5,
      color: rgb(0.4, 0.4, 0.4),
    });
    writer.y -= 4;
    writer.text("Firma", "regular", 9);
  }

  const total = writer.pages.length;
  writer.pages.forEach((page, index) => {
    page.drawText(`Página ${index + 1} de ${total}`, {
      x: PAGE.width - MARGIN - 70,
      y: MARGIN / 2,
      size: 8,
      font: fonts.regular,
      color: rgb(0.4, 0.4, 0.4),
    });
  });
  return doc.save();
}
