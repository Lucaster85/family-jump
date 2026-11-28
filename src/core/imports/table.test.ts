import { deflateRawSync } from "node:zlib";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { ImportFileError, MAX_XLSX_UNCOMPRESSED_BYTES, parseTable } from "./table";
import { zipUncompressedSize } from "./zip";

/** Arma un zip mínimo (un solo archivo) declarando el tamaño sin comprimir que se pida, sin generarlo de verdad. */
function fakeZip(
  declaredSize: number,
  compressed: Buffer = deflateRawSync(Buffer.from("x")),
): Buffer {
  const name = Buffer.from("a.xml");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(declaredSize, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const body = Buffer.concat([local, name, compressed]);
  const directory = Buffer.concat([central, name]);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(directory.length, 12);
  eocd.writeUInt32LE(body.length, 16);
  return Buffer.concat([body, directory, eocd]);
}

describe("planillas y bombas de compresión", () => {
  it("lee el tamaño descomprimido de una planilla real sin abrirla", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Hoja1").addRow(["Fecha", "Nombre"]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const size = zipUncompressedSize(buffer);
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThan(MAX_XLSX_UNCOMPRESSED_BYTES);
    const table = await parseTable(buffer);
    expect(table.headers).toEqual(["Fecha", "Nombre"]);
  });

  it("rechaza un archivo chico que declara gigas al descomprimirse, antes de abrirlo", async () => {
    const bomb = fakeZip(3 * 1024 * 1024 * 1024); // 3 GB declarados, pocos bytes reales
    expect(bomb.length).toBeLessThan(1000);
    expect(zipUncompressedSize(bomb)).toBe(3 * 1024 * 1024 * 1024);
    await expect(parseTable(bomb)).rejects.toBeInstanceOf(ImportFileError);
    await expect(parseTable(bomb)).rejects.toThrow(/demasiado grande/);
  });

  it("rechaza un zip ilegible o sin directorio", async () => {
    expect(zipUncompressedSize(Buffer.from("PK\x03\x04basura-sin-directorio"))).toBeNull();
    await expect(parseTable(Buffer.from("PK\x03\x04basura-sin-directorio"))).rejects.toBeInstanceOf(
      ImportFileError,
    );
  });

  it("un CSV común sigue funcionando", async () => {
    const table = await parseTable(Buffer.from("fecha,nombre\n2037-10-12,Feriado\n"));
    expect(table.rows).toEqual([{ fecha: "2037-10-12", nombre: "Feriado" }]);
  });
});
