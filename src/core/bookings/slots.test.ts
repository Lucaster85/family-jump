import { describe, expect, it } from "vitest";
import { resolveTemplate, type SlotTemplateData } from "./slots";

// Reglas de aforo: gana la primera que coincide (plan de la etapa 4, A2 y sección 4.2).
const zone = { id: "z", capacity: 60, turnoverMinutes: 10 };

function template(over: Partial<SlotTemplateData>): SlotTemplateData {
  return {
    id: "t",
    name: "Regla",
    weekdays: "1234567",
    timeFrom: null,
    timeTo: null,
    dateFrom: null,
    dateTo: null,
    holidayMode: "as_weekday",
    capacity: null,
    turnoverMinutes: null,
    position: 1,
    ...over,
  };
}

const vacaciones = template({
  id: "vac",
  name: "Vacaciones de invierno",
  dateFrom: "2027-07-13",
  dateTo: "2027-07-24",
  capacity: 100,
  position: 1,
});
const sabados = template({
  id: "sab",
  name: "Sábados de 15 a 19",
  weekdays: "6",
  timeFrom: "15:00",
  timeTo: "19:00",
  capacity: 80,
  turnoverMinutes: 15,
  position: 2,
});

describe("resolveTemplate", () => {
  it("sin reglas valen la capacidad y el recambio de la zona", () => {
    expect(
      resolveTemplate({ zone, templates: [], date: "2027-03-06", time: "15:00", isHoliday: false }),
    ).toEqual({ capacity: 60, turnoverMinutes: 10, templateId: null, templateName: null });
  });

  it("un sábado común: de 15 a 18 la regla de sábados; a las 19 y antes de las 15, la zona", () => {
    const at = (time: string) =>
      resolveTemplate({
        zone,
        templates: [vacaciones, sabados],
        date: "2027-03-06",
        time,
        isHoliday: false,
      });
    expect(at("15:00")).toMatchObject({ capacity: 80, turnoverMinutes: 15, templateId: "sab" });
    expect(at("18:00")).toMatchObject({ capacity: 80, templateId: "sab" });
    expect(at("19:00")).toMatchObject({ capacity: 60, turnoverMinutes: 10, templateId: null });
    expect(at("10:00")).toMatchObject({ capacity: 60, templateId: null });
  });

  it("un sábado de vacaciones gana la regla de arriba (vacaciones), aunque la de sábados también coincida", () => {
    const result = resolveTemplate({
      zone,
      templates: [sabados, vacaciones],
      date: "2027-07-17",
      time: "15:00",
      isHoliday: false,
    });
    expect(result).toMatchObject({ capacity: 100, turnoverMinutes: 10, templateId: "vac" });
  });

  it("con el orden invertido gana la de sábados", () => {
    const result = resolveTemplate({
      zone,
      templates: [
        { ...sabados, position: 1 },
        { ...vacaciones, position: 2 },
      ],
      date: "2027-07-17",
      time: "15:00",
      isHoliday: false,
    });
    expect(result).toMatchObject({ capacity: 80, templateId: "sab" });
  });

  it("una regla solo de recambio deja la capacidad de la zona", () => {
    const result = resolveTemplate({
      zone,
      templates: [template({ turnoverMinutes: 20 })],
      date: "2027-03-01",
      time: "11:00",
      isHoliday: false,
    });
    expect(result).toMatchObject({ capacity: 60, turnoverMinutes: 20 });
  });

  it("feriados: «nunca en feriados» no vale un feriado; «solo feriados» vale solo en feriados", () => {
    const noHoliday = template({
      id: "no",
      weekdays: "12345",
      holidayMode: "exclude",
      capacity: 40,
    });
    const onlyHoliday = template({ id: "fer", weekdays: "", holidayMode: "include", capacity: 90 });
    const monday = { zone, date: "2027-03-01", time: "11:00" };
    expect(
      resolveTemplate({ ...monday, templates: [noHoliday], isHoliday: true }).templateId,
    ).toBeNull();
    expect(resolveTemplate({ ...monday, templates: [noHoliday], isHoliday: false }).capacity).toBe(
      40,
    );
    expect(resolveTemplate({ ...monday, templates: [onlyHoliday], isHoliday: true }).capacity).toBe(
      90,
    );
    expect(
      resolveTemplate({ ...monday, templates: [onlyHoliday], isHoliday: false }).capacity,
    ).toBe(60);
  });

  it("una regla archivada no cuenta", () => {
    const result = resolveTemplate({
      zone,
      templates: [{ ...vacaciones, archived: true }],
      date: "2027-07-17",
      time: "15:00",
      isHoliday: false,
    });
    expect(result.templateId).toBeNull();
  });
});
