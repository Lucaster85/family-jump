import { describe, expect, it } from "vitest";
import {
  dayStatus,
  freeSeats,
  hourOptions,
  isSellable,
  slotStatus,
  type SlotView,
} from "./availability";
import { BOOKING_CODE_ALPHABET, generateBookingCode, isBookingCode } from "./codes";
import { ageWarnings, resolveLineNeeds, type BookableProduct, type JumpFacts } from "./rules";

// Motor de disponibilidad y reglas de qué se reserva (plan de la etapa 4, sección 4.3, A12, A14 a A16).
const H = 3_600_000;
const T15 = new Date("2027-03-03T18:00:00Z"); // miércoles 15:00 en Buenos Aires

function slot(over: Partial<SlotView> & { at: number; zoneId?: string }): SlotView {
  const { at, ...rest } = over;
  return {
    id: `${rest.zoneId ?? "main"}-${at}`,
    zoneId: "main",
    businessDate: "2027-03-03",
    startsAt: new Date(T15.getTime() + at * H),
    capacity: 60,
    blockedSeats: 0,
    occupied: 0,
    outsideHours: false,
    expiredHeld: 0,
    ...rest,
  };
}

const jump = (over: Partial<JumpFacts> = {}): JumpFacts => ({
  productId: "j1",
  zoneId: "main",
  zoneName: "Área principal",
  slotCount: 1,
  personsPerUnit: 1,
  requiresConsent: true,
  arrivalMinutes: 15,
  minAge: null,
  maxAge: null,
  ...over,
});

describe("freeSeats y slotStatus (A16)", () => {
  it("libre = capacidad − bloqueados − ocupados + retenidas vencidas, nunca menos de cero", () => {
    expect(
      freeSeats({
        capacity: 60,
        blockedSeats: 20,
        occupied: 30,
        outsideHours: false,
        expiredHeld: 0,
      }),
    ).toBe(10);
    expect(
      freeSeats({
        capacity: 60,
        blockedSeats: 0,
        occupied: 60,
        outsideHours: false,
        expiredHeld: 4,
      }),
    ).toBe(4);
    expect(
      freeSeats({
        capacity: 60,
        blockedSeats: 60,
        occupied: 5,
        outsideHours: false,
        expiredHeld: 0,
      }),
    ).toBe(0);
  });

  it("colores: libre, casi lleno (25 % o menos), completo, bloqueado, fuera de horario", () => {
    expect(slotStatus(slot({ at: 0, occupied: 44 }))).toBe("free");
    expect(slotStatus(slot({ at: 0, occupied: 45 }))).toBe("almost_full");
    expect(slotStatus(slot({ at: 0, occupied: 60 }))).toBe("full");
    expect(slotStatus(slot({ at: 0, blockedSeats: 60 }))).toBe("blocked");
    expect(slotStatus(slot({ at: 0, outsideHours: true }))).toBe("outside_hours");
    // Con bloqueo, el 25 % es de la capacidad efectiva: 40 efectivos, 10 libres = casi lleno.
    expect(slotStatus(slot({ at: 0, blockedSeats: 20, occupied: 30 }))).toBe("almost_full");
  });
});

describe("isSellable (punto 8 de 2.3)", () => {
  it("recepción vende la franja en curso hasta 20 minutos; la web, solo las que no empezaron", () => {
    const at = (minutes: number) => new Date(T15.getTime() + minutes * 60_000);
    expect(isSellable(T15, at(19), 20)).toBe(true);
    expect(isSellable(T15, at(20), 20)).toBe(false);
    expect(isSellable(T15, at(-1), 0)).toBe(true);
    expect(isSellable(T15, at(0), 0)).toBe(false);
  });
});

describe("hourOptions", () => {
  const base = {
    now: new Date("2027-03-01T03:00:00Z"),
    currentSlotMinutes: 0,
    lastDate: "2027-05-30",
  };

  it("un salto de 2 horas necesita dos franjas seguidas: la última hora del día no se ofrece", () => {
    const slots = [0, 1, 2].map((at) => slot({ at }));
    const options = hourOptions({
      ...base,
      needs: [{ jump: jump({ slotCount: 2 }), persons: 2 }],
      slots,
    });
    expect(options.map((o) => o.startsAt.getTime())).toEqual([T15.getTime(), T15.getTime() + H]);
  });

  it("el libre y el estado salen de la franja más exigente; si no entran, «Quedan N»", () => {
    const slots = [slot({ at: 0, occupied: 10 }), slot({ at: 1, occupied: 57 })];
    const [first] = hourOptions({
      ...base,
      needs: [{ jump: jump({ slotCount: 2 }), persons: 4 }],
      slots,
    });
    expect(first).toMatchObject({ free: 3, status: "full", sellable: false, reason: "Quedan 3" });
  });

  it("dos líneas en la misma zona se suman", () => {
    const slots = [slot({ at: 0, occupied: 55 })];
    const needs = [
      { jump: jump(), persons: 3 },
      { jump: jump({ productId: "j2" }), persons: 3 },
    ];
    expect(hourOptions({ ...base, needs, slots })[0].sellable).toBe(false);
    expect(hourOptions({ ...base, needs: needs.slice(0, 1), slots })[0].sellable).toBe(true);
  });

  it("bloqueada, fuera de horario y una retenida vencida que deja de contar", () => {
    const needs = [{ jump: jump(), persons: 1 }];
    expect(
      hourOptions({ ...base, needs, slots: [slot({ at: 0, blockedSeats: 60 })] })[0],
    ).toMatchObject({
      status: "blocked",
      reason: "Bloqueado",
    });
    expect(
      hourOptions({ ...base, needs, slots: [slot({ at: 0, outsideHours: true })] })[0].reason,
    ).toBe("Fuera de horario");
    expect(
      hourOptions({ ...base, needs, slots: [slot({ at: 0, occupied: 60, expiredHeld: 2 })] })[0],
    ).toMatchObject({ sellable: true, free: 2 });
  });

  it("canal: ya empezada; y fuera del horizonte", () => {
    const needs = [{ jump: jump(), persons: 1 }];
    const now = new Date(T15.getTime() + 10 * 60_000);
    expect(hourOptions({ ...base, now, needs, slots: [slot({ at: 0 })] })[0].reason).toBe(
      "Ya empezó",
    );
    expect(
      hourOptions({ ...base, now, currentSlotMinutes: 20, needs, slots: [slot({ at: 0 })] })[0]
        .sellable,
    ).toBe(true);
    expect(
      hourOptions({ ...base, lastDate: "2027-03-02", needs, slots: [slot({ at: 0 })] })[0].sellable,
    ).toBe(false);
  });

  it("dos zonas: la hora se ofrece solo si las dos tienen franja", () => {
    const needs = [
      { jump: jump(), persons: 1 },
      { jump: jump({ zoneId: "kids", zoneName: "Kids Zone" }), persons: 1 },
    ];
    const slots = [slot({ at: 0 }), slot({ at: 1 }), slot({ at: 1, zoneId: "kids" })];
    expect(hourOptions({ ...base, needs, slots }).map((o) => o.startsAt.getTime())).toEqual([
      T15.getTime() + H,
    ]);
  });

  it("estado del día: el mejor de sus horas vendibles", () => {
    const opt = (status: "free" | "almost_full" | "full", sellable = true) => ({
      startsAt: T15,
      status,
      free: 1,
      sellable,
      reason: null,
    });
    expect(dayStatus([])).toBe("closed");
    expect(dayStatus([opt("full", false)])).toBe("full");
    expect(dayStatus([opt("almost_full"), opt("free")])).toBe("free");
    expect(dayStatus([opt("almost_full")])).toBe("almost_full");
  });
});

describe("resolveLineNeeds (A12)", () => {
  const product = (over: Partial<BookableProduct>): BookableProduct => ({
    id: "j1",
    name: "1 hora",
    type: "timed_service",
    sellWeb: true,
    sellPos: true,
    archived: false,
    jump: jump(),
    groups: [],
    ...over,
  });
  const catalog = new Map<string, BookableProduct>([
    ["j1", product({})],
    [
      "fam",
      product({
        id: "fam",
        name: "Family Pack",
        jump: jump({ productId: "fam", personsPerUnit: 5 }),
      }),
    ],
    ["raw", product({ id: "raw", name: "Sin configurar", jump: null })],
    ["socks", product({ id: "socks", name: "Medias", type: "resale", jump: null })],
    ["pkg", product({ id: "pkg", name: "Cumple", type: "event_package", jump: null })],
    [
      "combo",
      product({
        id: "combo",
        name: "Salto + medias",
        type: "combo",
        jump: null,
        groups: [
          {
            id: "g1",
            name: "Salto",
            minChoices: 1,
            maxChoices: 1,
            options: [
              {
                id: "o1",
                productId: "j1",
                productVariantId: null,
                quantity: "1",
                quantityBasis: "per_unit",
                surcharge: "0",
                isDefault: true,
              },
            ],
          },
          {
            id: "g2",
            name: "Medias",
            minChoices: 1,
            maxChoices: 1,
            options: [
              {
                id: "o2",
                productId: "socks",
                productVariantId: null,
                quantity: "1",
                quantityBasis: "per_unit",
                surcharge: "0",
                isDefault: true,
              },
            ],
          },
        ],
      }),
    ],
    [
      "snack",
      product({
        id: "snack",
        name: "Merienda",
        type: "combo",
        jump: null,
        groups: [
          {
            id: "g3",
            name: "Medias",
            minChoices: 1,
            maxChoices: 1,
            options: [
              {
                id: "o3",
                productId: "socks",
                productVariantId: null,
                quantity: "1",
                quantityBasis: "per_unit",
                surcharge: "0",
                isDefault: true,
              },
            ],
          },
        ],
      }),
    ],
  ]);

  it("salto, Family Pack (5 por unidad), combo con salto y medias sin aforo", () => {
    const needs = resolveLineNeeds(
      [
        { productId: "j1", quantity: 2 },
        { productId: "fam", quantity: 1 },
        { productId: "combo", quantity: 3 },
        { productId: "socks", quantity: 2 },
      ],
      catalog,
      "reception",
    );
    expect(needs.map((n) => [n.productId, n.jump.productId, n.persons])).toEqual([
      ["j1", "j1", 2],
      ["fam", "fam", 5],
      ["combo", "j1", 3],
    ]);
  });

  it("errores claros: sin configurar, paquete de evento, combo sin salto, solo medias, canal", () => {
    const fail = (
      lines: { productId: string; quantity: number }[],
      channel: "web" | "reception" = "reception",
    ) => {
      try {
        resolveLineNeeds(lines, catalog, channel);
        return null;
      } catch (error) {
        return (error as Error).message;
      }
    };
    expect(fail([{ productId: "raw", quantity: 1 }])).toBe(
      "Falta configurar el salto de «Sin configurar».",
    );
    expect(fail([{ productId: "pkg", quantity: 1 }])).toContain("paquete de evento");
    expect(fail([{ productId: "snack", quantity: 1 }])).toBe(
      "«Merienda» no lleva un salto: no se reserva.",
    );
    expect(fail([{ productId: "socks", quantity: 1 }])).toBe(
      "Elegí al menos un salto o un combo con salto.",
    );
    const webOff = new Map(catalog);
    webOff.set("j1", product({ sellWeb: false }));
    expect(() => resolveLineNeeds([{ productId: "j1", quantity: 1 }], webOff, "web")).toThrow(
      "no se vende por la web",
    );
  });

  it("edades (A14): si todos los saltos tienen edades, el chico tiene que entrar en alguno", () => {
    const kids = {
      lineIndex: 0,
      productId: "k",
      productName: "Kids",
      persons: 1,
      jump: jump({ zoneName: "Kids Zone", minAge: 2, maxAge: 6 }),
    };
    const free = { lineIndex: 1, productId: "j1", productName: "1 hora", persons: 1, jump: jump() };
    const lucia = { firstName: "Lucía", birthDate: "2019-01-10" };
    expect(ageWarnings([kids], [lucia], "2027-03-03")).toEqual([
      "Lucía tiene 8 años; Kids Zone es de 2 a 6",
    ]);
    expect(ageWarnings([kids, free], [lucia], "2027-03-03")).toEqual([]);
    expect(
      ageWarnings([kids], [{ firstName: "Sin fecha", birthDate: null }], "2027-03-03"),
    ).toEqual([]);
    expect(
      ageWarnings([kids], [{ firstName: "Juan", birthDate: "2023-01-01" }], "2027-03-03"),
    ).toEqual([]);
  });
});

describe("códigos de reserva (A15)", () => {
  it("8 caracteres del alfabeto sin ambiguos", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateBookingCode();
      expect(code).toHaveLength(8);
      expect(isBookingCode(code)).toBe(true);
    }
    expect(BOOKING_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(isBookingCode("ABCD0123")).toBe(false);
  });
});
