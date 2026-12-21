import { describe, expect, it } from "vitest";
import { routineDays, routineLine } from "./calendarRoutines";
import { dayKey } from "./publishingCalendar";

describe("calendarRoutines", () => {
  const at = (day: number, hour: number) => new Date(2027, 0, day, hour).toISOString();

  it("groups runs by local day, earliest first", () => {
    const days = routineDays([
      { name: "b", at: at(4, 9) },
      { name: "a", at: at(4, 8) },
      { name: "a", at: at(11, 8) },
    ]);

    expect([...days.keys()]).toEqual([dayKey(new Date(2027, 0, 4)), dayKey(new Date(2027, 0, 11))]);
    expect(days.get(dayKey(new Date(2027, 0, 4)))?.map((run) => run.name)).toEqual(["a", "b"]);
  });

  it("says a day's routines in one line, with how many more", () => {
    const time = () => "08:00";

    expect(routineLine([], time)).toBe("");
    expect(routineLine([{ name: "weekly-review", at: at(4, 8) }], time)).toBe("weekly-review 08:00");
    expect(routineLine([{ name: "a", at: at(4, 8) }, { name: "b", at: at(4, 9) }, { name: "c", at: at(4, 10) }], time)).toBe("a 08:00 +2");
  });
});
