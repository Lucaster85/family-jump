import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Reservas (plan de la etapa 4, regla 6 de la sección 1 y paso RS4):
 * - El aforo se toca en un solo lugar: solo `src/core/bookings/capacity.ts` escribe `time_slots.occupied`
 *   y `booking_slot_allocations`.
 * - La reserva calcula el precio con `quoteCart` (la única forma de calcular un precio para cobrar).
 */
const root = process.cwd();
const CAPACITY = path.join("src", "core", "bookings", "capacity.ts");

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) files.push(full);
  }
  return files;
}

export function findCapacityWriters(files: { file: string; source: string }[]): string[] {
  // Escribir el contador: dentro de un `.set({ … })` o de un `.values({ … })` (leerlo no cuenta).
  const writesOccupied = /\.(set|values)\(\s*\{[^}]*\boccupied\s*:/;
  const touchesAllocations = /\.(insert|update|delete)\(\s*bookingSlotAllocations\s*\)/;
  const rawSql =
    /(UPDATE\s+`?time_slots`?[\s\S]{0,200}occupied|(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+`?booking_slot_allocations)/i;
  return files
    .filter(({ file }) => file !== CAPACITY)
    .filter(
      ({ source }) =>
        writesOccupied.test(source) || touchesAllocations.test(source) || rawSql.test(source),
    )
    .map(({ file }) => file);
}

describe("estructura: el aforo se toca en un solo lugar", () => {
  const files = walk(path.join(root, "src")).map((full) => ({
    file: path.relative(root, full),
    source: readFileSync(full, "utf8"),
  }));

  it("solo capacity.ts escribe time_slots.occupied y booking_slot_allocations", () => {
    expect(findCapacityWriters(files)).toEqual([]);
  });

  it("el verificador detecta una escritura fuera de lugar", () => {
    expect(
      findCapacityWriters([
        { file: "src/modules/bookings/x.ts", source: "db.update(timeSlots).set({ occupied: 3 })" },
        { file: "src/core/bookings/y.ts", source: "db.insert(bookingSlotAllocations).values({})" },
        { file: CAPACITY, source: "db.update(timeSlots).set({ occupied: 1 })" },
      ]),
    ).toEqual(["src/modules/bookings/x.ts", "src/core/bookings/y.ts"]);
  });

  it("createBooking calcula con quoteCart y no usa el motor de precios por su cuenta", () => {
    const service = readFileSync(path.join(root, "src/core/bookings/service.ts"), "utf8");
    expect(service).toMatch(/deps\.quoteCart\(/);
    expect(service).not.toMatch(
      /import\s*\{[^}]*\bquote\b[^}]*\}\s*from\s*["']\.\.\/pricing\/quote["']/,
    );
    // Toda acción que crea, reprograma o recalcula una reserva le pasa `quoteCart`.
    for (const { file, source } of files.filter(({ file }) =>
      file.startsWith(path.join("src", "modules")),
    )) {
      if (/\b(createBooking|reprogramBooking|recalculateBooking)\(/.test(source))
        expect(source, file).toMatch(/quoteCart/);
    }
  });
});

describe("estructura: con el módulo apagado, las acciones del cliente no existen", () => {
  it("toda acción de reservas para clientes declara el módulo (las del personal lo traen en el permiso)", () => {
    const dir = path.join(root, "src/modules/bookings/actions");
    for (const file of readdirSync(dir)) {
      const source = readFileSync(path.join(dir, file), "utf8");
      for (const match of source.matchAll(/kind: "customer" \},\n(.*)\n/g))
        expect(match[1].trim(), file).toBe('module: "bookings",');
    }
  });
});
