import { getTableConfig } from "drizzle-orm/mysql-core";
import { describe, expect, it } from "vitest";
import {
  CUSTOMER_REFERENCES,
  MERGE_EXEMPT_REFERENCES,
  PARTICIPANT_REFERENCES,
} from "../../src/core/customers/merge";
import { tablesOf } from "../../src/core/db/audit";
import * as schema from "../../src/core/db/schema";

/**
 * La fusión de fichas mueve todo lo que apunta a la ficha descartada. Si una etapa suma una tabla que
 * apunta a un cliente o a un participante (reservas, ventas…) y no la agrega a la lista de la fusión,
 * esa fila quedaría colgada de una ficha archivada. Esta prueba lo detecta.
 */
describe("estructura: la fusión conoce todas las referencias a clientes y participantes", () => {
  const references = (target: string) => {
    const found: string[] = [];
    for (const table of tablesOf(schema)) {
      const config = getTableConfig(table);
      for (const fk of config.foreignKeys) {
        const built = fk.reference();
        if (getTableConfig(built.foreignTable).name !== target) continue;
        for (const column of built.columns) found.push(`${config.name}.${column.name}`);
      }
    }
    return found.sort();
  };

  it("cada clave foránea a customers.id está en CUSTOMER_REFERENCES (o es la marca de la fusión)", () => {
    const listed = [...CUSTOMER_REFERENCES.map((r) => r.name), ...MERGE_EXEMPT_REFERENCES].sort();
    expect(references("customers").filter((name) => !listed.includes(name))).toEqual([]);
  });

  it("cada clave foránea a participants.id está en PARTICIPANT_REFERENCES (o es la marca de la fusión)", () => {
    const listed = [
      ...PARTICIPANT_REFERENCES.map((r) => r.name),
      ...MERGE_EXEMPT_REFERENCES,
    ].sort();
    expect(references("participants").filter((name) => !listed.includes(name))).toEqual([]);
  });

  it("las listas no tienen columnas que no existen", () => {
    for (const reference of [...CUSTOMER_REFERENCES, ...PARTICIPANT_REFERENCES]) {
      const [table, column] = reference.name.split(".");
      expect(getTableConfig(reference.table).name).toBe(table);
      expect(reference.column.name).toBe(column);
    }
  });
});
