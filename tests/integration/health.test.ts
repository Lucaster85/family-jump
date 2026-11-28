import { afterAll, describe, expect, it } from "vitest";
import { GET } from "../../src/app/api/health/route";
import { getPool } from "../../src/core/db/client";

afterAll(async () => {
  await getPool().end();
});

describe("/api/health", () => {
  it("responde bien si conecta a la base y no hay migraciones pendientes", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
