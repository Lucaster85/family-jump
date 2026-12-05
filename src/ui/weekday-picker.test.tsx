// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { TimeRangeField } from "./time-range-field";
import { normalizeWeekdays, WeekdayPicker } from "./weekday-picker";

afterEach(cleanup);

function Days({ initial }: { initial: string }) {
  const [value, setValue] = React.useState(initial);
  return (
    <>
      <WeekdayPicker id="dias" value={value} onChange={setValue} />
      <output>{value}</output>
    </>
  );
}

describe("WeekdayPicker", () => {
  it("prende y apaga días y mantiene el orden", async () => {
    render(<Days initial="5" />);
    expect(screen.getByRole("button", { name: "Viernes" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Lunes" }));
    expect(screen.getByText("15")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Viernes" }));
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("los atajos", async () => {
    render(<Days initial="" />);
    await userEvent.click(screen.getByRole("button", { name: "Lunes a viernes" }));
    expect(screen.getByText("12345")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Fin de semana" }));
    expect(screen.getByText("67")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(screen.getByText("1234567")).toBeInTheDocument();
  });

  it("normaliza: en orden, sin repetir y solo de 1 a 7", () => {
    expect(normalizeWeekdays("5318")).toBe("135");
    expect(normalizeWeekdays("1123")).toBe("123");
  });
});

function Range({ allDay }: { allDay?: boolean }) {
  const [range, setRange] = React.useState({ from: "", to: "" });
  return (
    <>
      <TimeRangeField
        id="horas"
        allDay={allDay}
        from={range.from}
        to={range.to}
        onChange={(from, to) => setRange({ from, to })}
      />
      <output>{`${range.from}-${range.to}`}</output>
    </>
  );
}

describe("TimeRangeField", () => {
  it("con «Todo el día», las horas quedan vacías; al apagarlo propone un horario", async () => {
    render(<Range allDay />);
    expect(screen.getByRole("checkbox", { name: "Todo el día" })).toBeChecked();
    expect(screen.queryByLabelText("Desde")).toBeNull();
    await userEvent.click(screen.getByRole("checkbox", { name: "Todo el día" }));
    expect(screen.getByLabelText("Desde")).toHaveValue("10:00");
    expect(screen.getByLabelText("Hasta")).toHaveValue("18:00");
  });

  it("sin «Todo el día», siempre muestra desde y hasta", () => {
    render(<Range />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByLabelText("Desde")).toBeInTheDocument();
  });
});
