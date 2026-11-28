import { describe, expect, it } from "vitest";
import { formatAuditLine } from "./audit-line";

describe("línea de auditoría", () => {
  it("muestra quién y cuándo, en la hora de la sede", () => {
    const line = formatAuditLine({
      createdAt: new Date("2026-03-16T01:00:00Z"),
      updatedAt: new Date("2026-03-17T15:30:00Z"),
      createdBy: "Ana Pérez",
      updatedBy: "Luis Gómez",
    });
    expect(line).toBe(
      "Creado por Ana Pérez el 15/03/2026, 22:00; última modificación por Luis Gómez el 17/03/2026, 12:30",
    );
  });

  it("sin actor dice que fue el sistema", () => {
    const line = formatAuditLine({
      createdAt: new Date("2026-03-16T12:00:00Z"),
      updatedAt: new Date("2026-03-16T12:00:00Z"),
      createdBy: null,
    });
    expect(line).toContain("Creado por el sistema");
    expect(line).toContain("última modificación por el sistema");
  });
});
