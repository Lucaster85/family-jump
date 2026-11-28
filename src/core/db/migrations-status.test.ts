import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { countPendingMigrations, readJournalTimestamps, waitForSchema } from "./migrations-status";

function journalDir(whens: number[]): string {
  const dir = mkdtempSync(path.join(tmpdir(), "fj-journal-"));
  mkdirSync(path.join(dir, "meta"));
  writeFileSync(
    path.join(dir, "meta", "_journal.json"),
    JSON.stringify({ entries: whens.map((when) => ({ when })) }),
  );
  return dir;
}

const runnerWith = (last: string | number | null) => ({
  query: async () => [[{ last }]] as [unknown],
});

describe("estado de las migraciones", () => {
  it("lee las marcas de tiempo del diario de migraciones", () => {
    expect(readJournalTimestamps(journalDir([10, 20]))).toEqual([10, 20]);
  });

  it("con todo aplicado no hay pendientes", async () => {
    expect(await countPendingMigrations(runnerWith("20"), journalDir([10, 20]))).toBe(0);
  });

  it("cuenta las que faltan (la base devuelve el número como texto)", async () => {
    expect(await countPendingMigrations(runnerWith("10"), journalDir([10, 20, 30]))).toBe(2);
  });

  it("con la tabla de migraciones vacía están todas pendientes", async () => {
    expect(await countPendingMigrations(runnerWith(null), journalDir([10, 20]))).toBe(2);
  });

  it("si la tabla de migraciones no existe, están todas pendientes", async () => {
    const runner = {
      query: async () => {
        throw Object.assign(new Error("no table"), { code: "ER_NO_SUCH_TABLE" });
      },
    };
    expect(await countPendingMigrations(runner, journalDir([10, 20]))).toBe(2);
  });

  it("otros errores de la base se propagan", async () => {
    const runner = {
      query: async () => {
        throw Object.assign(new Error("caída"), { code: "ECONNREFUSED" });
      },
    };
    await expect(countPendingMigrations(runner, journalDir([10]))).rejects.toThrow("caída");
  });

  it("el worker espera hasta que el esquema esté al día", async () => {
    let calls = 0;
    const runner = {
      query: async () => {
        calls += 1;
        return [[{ last: calls < 3 ? "10" : "20" }]] as [unknown];
      },
    };
    const logs: string[] = [];
    await waitForSchema(runner, {
      migrationsDir: journalDir([10, 20]),
      log: (message) => logs.push(message),
      sleep: async () => {},
    });
    expect(calls).toBe(3);
    expect(logs).toHaveLength(2);
  });
});
